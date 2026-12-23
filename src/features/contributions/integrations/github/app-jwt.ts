import crypto from "node:crypto";

/**
 * The signed JWT GitHub wants before it will mint an installation token.
 *
 * GitHub accepts at most ten minutes of lifetime and rejects a clock that is
 * ahead, so the token is backdated a minute and lives for nine.
 */
export const APP_JWT_BACKDATE_SECONDS = 60;
export const APP_JWT_LIFETIME_SECONDS = 540;

export interface AppJwtClaims {
  iat: number;
  exp: number;
  iss: string;
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function buildAppJwtClaims(appId: string, nowMs: number): AppJwtClaims {
  const issuedAt = Math.floor(nowMs / 1000) - APP_JWT_BACKDATE_SECONDS;

  return {
    iat: issuedAt,
    exp: issuedAt + APP_JWT_LIFETIME_SECONDS,
    iss: appId,
  };
}

export function buildAppJwt(
  appId: string,
  privateKeyPem: string,
  nowMs: number = Date.now(),
): string {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify(buildAppJwtClaims(appId, nowMs)));
  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(signingInput)
    .sign(privateKeyPem);

  return `${signingInput}.${base64url(signature)}`;
}
