import "server-only";

import crypto from "node:crypto";

/**
 * Verification for GitHub webhook deliveries.
 *
 * GitHub signs the raw request body with the webhook secret and sends the digest
 * in `X-Hub-Signature-256`. The body must be verified before it is parsed: a
 * parsed-and-restringified body no longer matches the digest, and accepting an
 * unsigned delivery would let anyone post pull request events into the
 * programme's records.
 */

export const GITHUB_WEBHOOK_SECRET_ENV = "GITHUB_WEBHOOK_SECRET";
export const GITHUB_WEBHOOK_SIGNATURE_HEADER = "x-hub-signature-256";
export const GITHUB_WEBHOOK_EVENT_HEADER = "x-github-event";

const SIGNATURE_PREFIX = "sha256=";
const DIGEST_PATTERN = /^[0-9a-f]{64}$/;

export function readWebhookSecret(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const secret = env[GITHUB_WEBHOOK_SECRET_ENV]?.trim();
  return secret && secret.length > 0 ? secret : null;
}

export function computeWebhookSignature(
  payload: string,
  secret: string,
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("hex");
}

export function verifyWebhookSignature(options: {
  payload: string;
  signature: string | null;
  secret: string | null;
}): boolean {
  const { payload, signature, secret } = options;

  if (!secret || !signature || !signature.startsWith(SIGNATURE_PREFIX)) {
    return false;
  }

  const provided = signature
    .slice(SIGNATURE_PREFIX.length)
    .trim()
    .toLowerCase();

  if (!DIGEST_PATTERN.test(provided)) {
    return false;
  }

  const expected = computeWebhookSignature(payload, secret);
  const expectedBytes = Buffer.from(expected, "hex");
  const providedBytes = Buffer.from(provided, "hex");

  if (expectedBytes.length !== providedBytes.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBytes, providedBytes);
}
