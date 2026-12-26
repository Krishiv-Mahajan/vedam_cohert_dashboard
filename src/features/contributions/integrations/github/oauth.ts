import "server-only";

import crypto from "node:crypto";

/**
 * The member side of GitHub: the "Connect GitHub" handshake that proves which
 * GitHub account a member owns.
 *
 * The App credentials in `app-auth.ts` let the dashboard read repositories. They
 * cannot prove who a person is on GitHub, so this is a separate OAuth
 * application: the member is sent to GitHub, comes back with a code, the code is
 * exchanged server-side, and the only thing kept is the immutable numeric user
 * id. The access token is used once to read the identity and then dropped; it is
 * never stored, logged, or returned to the browser.
 *
 * Scope is `read:user`, the smallest scope that returns an id and login. Reading
 * a member's private repositories is a separate decision the programme owner has
 * not made, so nothing here asks for it.
 */

export const GITHUB_OAUTH_CLIENT_ID_ENV = "GITHUB_OAUTH_CLIENT_ID";
export const GITHUB_OAUTH_CLIENT_SECRET_ENV = "GITHUB_OAUTH_CLIENT_SECRET";
export const GITHUB_OAUTH_STATE_COOKIE = "vedam_github_oauth_state";
export const GITHUB_OAUTH_STATE_MAX_AGE_SECONDS = 600;
export const GITHUB_OAUTH_SCOPE = "read:user";

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const ACCESS_TOKEN_URL = "https://github.com/login/oauth/access_token";
const USER_URL = "https://api.github.com/user";
const GITHUB_REQUEST_TIMEOUT_MS = 10_000;
const GITHUB_USER_AGENT = "vedam-cohort-dashboard";

export type GitHubConnectFailure =
  | "not_configured"
  | "denied"
  | "state_mismatch"
  | "exchange_failed"
  | "identity_failed";

export const GITHUB_CONNECT_MESSAGES: Record<GitHubConnectFailure, string> = {
  not_configured:
    "GitHub sign-in is not configured on this deployment yet. Nothing was linked.",
  denied: "GitHub sign-in was cancelled, so nothing was linked.",
  state_mismatch:
    "That sign-in attempt did not come from this browser session. Start again from your profile.",
  exchange_failed:
    "GitHub did not accept the sign-in just now. Try again in a moment.",
  identity_failed:
    "GitHub did not tell us which account signed in. Try again in a moment.",
};

export class GitHubConnectError extends Error {
  readonly failure: GitHubConnectFailure;

  constructor(failure: GitHubConnectFailure, message?: string) {
    super(message ?? GITHUB_CONNECT_MESSAGES[failure]);
    this.name = "GitHubConnectError";
    this.failure = failure;
  }
}

export interface GitHubOAuthCredentials {
  clientId: string;
  clientSecret: string;
}

export function readGitHubOAuthCredentials(
  env: Record<string, string | undefined> = process.env,
): GitHubOAuthCredentials | null {
  const clientId = env[GITHUB_OAUTH_CLIENT_ID_ENV]?.trim();
  const clientSecret = env[GITHUB_OAUTH_CLIENT_SECRET_ENV]?.trim();

  if (!clientId || !clientSecret) {
    return null;
  }

  return { clientId, clientSecret };
}

/** Random, single-use state that ties the callback to the browser that started it. */
export function createOAuthState(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/** Compares two states without leaking, by timing, where they differ. */
export function statesMatch(
  expected: string,
  received: string | null,
): boolean {
  if (!expected || !received) {
    return false;
  }

  const expectedBytes = Buffer.from(expected, "utf8");
  const receivedBytes = Buffer.from(received, "utf8");

  if (expectedBytes.length !== receivedBytes.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBytes, receivedBytes);
}

export function buildAuthorizeUrl(options: {
  clientId: string;
  redirectUri: string;
  state: string;
  scope?: string;
}): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", options.clientId);
  url.searchParams.set("redirect_uri", options.redirectUri);
  url.searchParams.set("state", options.state);
  url.searchParams.set("scope", options.scope ?? GITHUB_OAUTH_SCOPE);
  url.searchParams.set("allow_signup", "false");

  return url.toString();
}

interface AccessTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

/** Exchanges the one-time code for a token that lives only inside this call. */
export async function exchangeCodeForToken(options: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  const {
    code,
    clientId,
    clientSecret,
    redirectUri,
    fetchImpl = fetch,
  } = options;

  let response: Response;

  try {
    response = await fetchImpl(ACCESS_TOKEN_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": GITHUB_USER_AGENT,
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new GitHubConnectError("exchange_failed");
  }

  if (!response.ok) {
    throw new GitHubConnectError("exchange_failed");
  }

  const payload = (await response
    .json()
    .catch(() => null)) as AccessTokenResponse | null;

  if (!payload?.access_token) {
    throw new GitHubConnectError("exchange_failed");
  }

  return payload.access_token;
}

export interface GitHubIdentity {
  githubUserId: number;
  login: string;
}

/** Reads the immutable GitHub user id and current login for a token. */
export async function readGitHubIdentity(options: {
  accessToken: string;
  fetchImpl?: typeof fetch;
}): Promise<GitHubIdentity> {
  const { accessToken, fetchImpl = fetch } = options;

  let response: Response;

  try {
    response = await fetchImpl(USER_URL, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${accessToken}`,
        "User-Agent": GITHUB_USER_AGENT,
      },
      signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new GitHubConnectError("identity_failed");
  }

  if (!response.ok) {
    throw new GitHubConnectError("identity_failed");
  }

  const payload = (await response.json().catch(() => null)) as {
    id?: number;
    login?: string;
  } | null;

  if (
    typeof payload?.id !== "number" ||
    payload.id <= 0 ||
    typeof payload.login !== "string" ||
    payload.login.length === 0
  ) {
    throw new GitHubConnectError("identity_failed");
  }

  return { githubUserId: payload.id, login: payload.login };
}

/**
 * Where to send the member after the handshake. Only a path inside this app is
 * accepted, so a crafted link cannot turn the callback into an open redirect.
 */
export function safeReturnPath(value: string | null | undefined): string {
  const fallback = "/settings/profile";

  if (!value) {
    return fallback;
  }

  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return fallback;
  }

  return value;
}

/**
 * Builds a redirect back into the app with a result code attached.
 *
 * The return path may already carry a query of its own, so the code is appended
 * with URL rather than string concatenation; a second "?" would leave the member
 * on a broken path instead of their profile.
 */
export function buildResultRedirect(
  origin: string,
  path: string,
  code: string,
): string {
  const url = new URL(path, origin);
  url.searchParams.set("github", code);
  return url.toString();
}
