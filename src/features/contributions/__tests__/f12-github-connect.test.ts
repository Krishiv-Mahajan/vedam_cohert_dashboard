import crypto from "node:crypto";

import {
  GITHUB_CONNECT_MESSAGES,
  buildResultRedirect,
  GITHUB_OAUTH_SCOPE,
  GitHubConnectError,
  buildAuthorizeUrl,
  createOAuthState,
  exchangeCodeForToken,
  readGitHubIdentity,
  readGitHubOAuthCredentials,
  safeReturnPath,
  statesMatch,
} from "../integrations/github/oauth";
import {
  computeWebhookSignature,
  readWebhookSecret,
  verifyWebhookSignature,
} from "../integrations/github/webhook-signature";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`PASS: ${message}`);
  } else {
    failed++;
    console.error(`FAIL: ${message}`);
  }
}

async function expectFailure(
  run: () => Promise<unknown>,
  failure: string,
  message: string,
) {
  try {
    await run();
    assert(false, `${message} (no error raised)`);
  } catch (error) {
    assert(
      error instanceof GitHubConnectError && error.failure === failure,
      message,
    );
  }
}

function testCredentials() {
  assert(
    readGitHubOAuthCredentials({}) === null,
    "no credentials are read when the environment is empty",
  );
  assert(
    readGitHubOAuthCredentials({
      GITHUB_OAUTH_CLIENT_ID: "client",
    }) === null,
    "a client id without a secret is not a usable configuration",
  );
  assert(
    readGitHubOAuthCredentials({
      GITHUB_OAUTH_CLIENT_SECRET: "secret",
    }) === null,
    "a client secret without an id is not a usable configuration",
  );

  const credentials = readGitHubOAuthCredentials({
    GITHUB_OAUTH_CLIENT_ID: "  client-id  ",
    GITHUB_OAUTH_CLIENT_SECRET: " client-secret ",
  });

  assert(
    credentials?.clientId === "client-id" &&
      credentials?.clientSecret === "client-secret",
    "credentials are trimmed before use",
  );
}

function testState() {
  const first = createOAuthState();
  const second = createOAuthState();

  assert(first !== second, "each sign-in attempt gets its own state");
  assert(first.length >= 32, "state carries enough entropy to be unguessable");
  assert(
    /^[A-Za-z0-9_-]+$/.test(first),
    "state is URL safe so it survives the round trip",
  );
  assert(statesMatch(first, first), "a state matches itself");
  assert(!statesMatch(first, second), "a different state does not match");
  assert(!statesMatch(first, null), "a missing state never matches");
  assert(!statesMatch("", ""), "empty states never match");
  assert(
    !statesMatch(first, first.slice(0, -1)),
    "a truncated state does not match",
  );
}

function testAuthorizeUrl() {
  const url = new URL(
    buildAuthorizeUrl({
      clientId: "client-id",
      redirectUri: "https://app.example.com/api/integrations/github/callback",
      state: "state-value",
    }),
  );

  assert(
    url.origin === "https://github.com" &&
      url.pathname === "/login/oauth/authorize",
    "the authorize URL points at GitHub's OAuth endpoint",
  );
  assert(
    url.searchParams.get("client_id") === "client-id",
    "client id is sent",
  );
  assert(
    url.searchParams.get("redirect_uri") ===
      "https://app.example.com/api/integrations/github/callback",
    "the callback is sent",
  );
  assert(url.searchParams.get("state") === "state-value", "state is sent");
  assert(
    url.searchParams.get("scope") === GITHUB_OAUTH_SCOPE &&
      GITHUB_OAUTH_SCOPE === "read:user",
    "only the read:user scope is requested",
  );
  assert(
    url.searchParams.get("allow_signup") === "false",
    "sign-up is not offered through the programme's client",
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function testCodeExchange() {
  let seenUrl = "";
  let seenBody: Record<string, unknown> = {};

  const token = await exchangeCodeForToken({
    code: "the-code",
    clientId: "client-id",
    clientSecret: "client-secret",
    redirectUri: "https://app.example.com/cb",
    fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenBody = JSON.parse(String(init?.body ?? "{}"));
      return jsonResponse({ access_token: "gho_token" });
    }) as typeof fetch,
  });

  assert(token === "gho_token", "a code is exchanged for a token");
  assert(
    seenUrl === "https://github.com/login/oauth/access_token",
    "the exchange goes to GitHub's token endpoint",
  );
  assert(
    seenBody.client_id === "client-id" &&
      seenBody.client_secret === "client-secret" &&
      seenBody.code === "the-code" &&
      seenBody.redirect_uri === "https://app.example.com/cb",
    "the exchange sends the client, the code and the same callback",
  );

  await expectFailure(
    () =>
      exchangeCodeForToken({
        code: "the-code",
        clientId: "client-id",
        clientSecret: "client-secret",
        redirectUri: "https://app.example.com/cb",
        fetchImpl: (async () => jsonResponse({}, 500)) as typeof fetch,
      }),
    "exchange_failed",
    "a rejected exchange is reported as a failed exchange",
  );

  await expectFailure(
    () =>
      exchangeCodeForToken({
        code: "the-code",
        clientId: "client-id",
        clientSecret: "client-secret",
        redirectUri: "https://app.example.com/cb",
        fetchImpl: (async () =>
          jsonResponse({ error: "bad_verification_code" })) as typeof fetch,
      }),
    "exchange_failed",
    "an error payload with no token is a failed exchange",
  );

  await expectFailure(
    () =>
      exchangeCodeForToken({
        code: "the-code",
        clientId: "client-id",
        clientSecret: "client-secret",
        redirectUri: "https://app.example.com/cb",
        fetchImpl: (async () => {
          throw new Error("network down");
        }) as typeof fetch,
      }),
    "exchange_failed",
    "a network failure during the exchange is reported, not thrown raw",
  );
}

async function testIdentityRead() {
  let seenAuthorization = "";

  const identity = await readGitHubIdentity({
    accessToken: "gho_token",
    fetchImpl: (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      seenAuthorization = headers.get("Authorization") ?? "";
      return jsonResponse({ id: 6247955, login: "devjaiswal" });
    }) as typeof fetch,
  });

  assert(
    identity.githubUserId === 6247955 && identity.login === "devjaiswal",
    "the immutable user id and login are read from GitHub",
  );
  assert(
    seenAuthorization === "Bearer gho_token",
    "the token is sent as a bearer header",
  );

  await expectFailure(
    () =>
      readGitHubIdentity({
        accessToken: "gho_token",
        fetchImpl: (async () =>
          jsonResponse({ login: "no-id" })) as typeof fetch,
      }),
    "identity_failed",
    "a payload with no user id is refused",
  );

  await expectFailure(
    () =>
      readGitHubIdentity({
        accessToken: "gho_token",
        fetchImpl: (async () => jsonResponse({}, 401)) as typeof fetch,
      }),
    "identity_failed",
    "an unauthorised identity read is refused",
  );
}

function testReturnPath() {
  assert(
    safeReturnPath("/settings/profile") === "/settings/profile",
    "a path inside the app is kept",
  );
  assert(
    safeReturnPath("/app/contributions?x=1") === "/app/contributions?x=1",
    "a path with a query is kept",
  );
  assert(
    safeReturnPath("//evil.example.com") === "/settings/profile",
    "a protocol-relative URL falls back to the profile",
  );
  assert(
    safeReturnPath("https://evil.example.com") === "/settings/profile",
    "an absolute URL falls back to the profile",
  );
  assert(
    safeReturnPath("/\\evil.example.com") === "/settings/profile",
    "a backslash path falls back to the profile",
  );
  assert(
    safeReturnPath(null) === "/settings/profile",
    "a missing return path falls back to the profile",
  );
}

function testResultRedirect() {
  assert(
    buildResultRedirect(
      "https://app.example.com",
      "/settings/profile",
      "connected",
    ) === "https://app.example.com/settings/profile?github=connected",
    "a result code is attached to the profile path",
  );
  assert(
    buildResultRedirect(
      "https://app.example.com",
      "/settings/profile?tab=identity",
      "already_linked",
    ) ===
      "https://app.example.com/settings/profile?tab=identity&github=already_linked",
    "a return path that already has a query keeps it and gains the code",
  );
}

function testWebhookSignature() {
  const payload = JSON.stringify({ action: "opened", number: 12 });
  const secret = "webhook-secret";
  const signature = `sha256=${computeWebhookSignature(payload, secret)}`;

  assert(
    computeWebhookSignature(payload, secret) ===
      crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex"),
    "the signature is an HMAC-SHA256 digest of the raw body",
  );
  assert(
    verifyWebhookSignature({ payload, signature, secret }),
    "a correctly signed delivery is accepted",
  );
  assert(
    !verifyWebhookSignature({ payload, signature, secret: "other-secret" }),
    "a delivery signed with another secret is refused",
  );
  assert(
    !verifyWebhookSignature({ payload: payload + " ", signature, secret }),
    "a body that changed after signing is refused",
  );
  assert(
    !verifyWebhookSignature({ payload, signature: null, secret }),
    "an unsigned delivery is refused",
  );
  assert(
    !verifyWebhookSignature({ payload, signature, secret: null }),
    "a delivery is refused when no secret is configured",
  );
  assert(
    !verifyWebhookSignature({
      payload,
      signature: signature.replace("sha256=", "sha1="),
      secret,
    }),
    "a digest under another algorithm is refused",
  );
  assert(
    !verifyWebhookSignature({ payload, signature: "sha256=not-hex", secret }),
    "a malformed digest is refused",
  );
  assert(
    readWebhookSecret({ GITHUB_WEBHOOK_SECRET: "  " }) === null,
    "a blank webhook secret is treated as missing",
  );
  assert(
    readWebhookSecret({ GITHUB_WEBHOOK_SECRET: " webhook-secret " }) ===
      "webhook-secret",
    "the webhook secret is trimmed before use",
  );
}

function testMessages() {
  const failures = [
    "not_configured",
    "denied",
    "state_mismatch",
    "exchange_failed",
    "identity_failed",
  ] as const;

  assert(
    failures.every((failure) => GITHUB_CONNECT_MESSAGES[failure].length > 0),
    "every failure has a sentence the member can act on",
  );
  assert(
    new GitHubConnectError("denied").message === GITHUB_CONNECT_MESSAGES.denied,
    "an error carries its member-facing sentence",
  );
}

async function main() {
  testCredentials();
  testState();
  testAuthorizeUrl();
  await testCodeExchange();
  await testIdentityRead();
  testReturnPath();
  testResultRedirect();
  testWebhookSignature();
  testMessages();

  console.log(
    `\n=== F12 GITHUB CONNECT UNIT TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
  );
  if (failed > 0) {
    process.exit(1);
  }
}

main();
