import "server-only";

import { buildAppJwt } from "./app-jwt";

/**
 * A server-side GitHub App installation, used to read pull requests and issues
 * as the dashboard rather than as a person.
 *
 * The App is installed on the repositories the programme reads, so its token
 * reaches nothing else, and every installation token expires within the hour
 * instead of living on in a secret nobody rotates.
 */
export const GITHUB_APP_ID_ENV = "GITHUB_APP_ID";
export const GITHUB_APP_INSTALLATION_ID_ENV = "GITHUB_APP_INSTALLATION_ID";
export const GITHUB_APP_PRIVATE_KEY_ENV = "GITHUB_APP_PRIVATE_KEY";

const TOKEN_REFRESH_MARGIN_MS = 60_000;

export interface GitHubAppCredentials {
  appId: string;
  installationId: string;
  privateKey: string;
}

export interface InstallationToken {
  token: string;
  expiresAt: number;
}

export function readGitHubAppCredentials(
  env: Record<string, string | undefined> = process.env,
): GitHubAppCredentials | null {
  const appId = env[GITHUB_APP_ID_ENV]?.trim();
  const installationId = env[GITHUB_APP_INSTALLATION_ID_ENV]?.trim();
  const privateKey = env[GITHUB_APP_PRIVATE_KEY_ENV]?.replace(
    /\\n/g,
    "\n",
  ).trim();

  if (!appId || !installationId || !privateKey) {
    return null;
  }

  return { appId, installationId, privateKey };
}

let cached: InstallationToken | null = null;

export function resetInstallationTokenCache() {
  cached = null;
}

export async function getInstallationToken(
  credentials: GitHubAppCredentials,
  nowMs: number = Date.now(),
): Promise<InstallationToken> {
  if (cached && cached.expiresAt - TOKEN_REFRESH_MARGIN_MS > nowMs) {
    return cached;
  }

  const jwt = buildAppJwt(credentials.appId, credentials.privateKey, nowMs);

  const response = await fetch(
    `https://api.github.com/app/installations/${encodeURIComponent(credentials.installationId)}/access_tokens`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${jwt}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "vedam-cohort-dashboard",
      },
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error(
      `GitHub refused an installation token (${response.status})`,
    );
  }

  const body = (await response.json()) as { token: string; expires_at: string };

  cached = {
    token: body.token,
    expiresAt: Date.parse(body.expires_at),
  };

  return cached;
}
