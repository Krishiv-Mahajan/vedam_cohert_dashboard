import { NextResponse } from "next/server";

import {
  GITHUB_WEBHOOK_EVENT_HEADER,
  GITHUB_WEBHOOK_SIGNATURE_HEADER,
  readWebhookSecret,
  verifyWebhookSignature,
} from "@/features/contributions/integrations/github/webhook-signature";

export const runtime = "nodejs";

/**
 * GitHub webhook receiver.
 *
 * The delivery is verified against the raw body before anything reads it, so a
 * request that is not signed with the webhook secret is refused outright.
 *
 * Delivery handling stops at that boundary for now: recording a pull request
 * from a webhook needs a write path that does not belong to a member's session,
 * and the programme's ingestion runs as the learner under RLS. Rather than
 * quietly widening that with service-role writes, unhandled events are
 * acknowledged and ignored, which is what GitHub expects from a receiver that
 * takes the delivery and does nothing with it.
 */
export async function POST(request: Request) {
  const secret = readWebhookSecret();

  if (!secret) {
    return NextResponse.json(
      { ok: false, message: "Webhooks are not configured on this deployment." },
      { status: 503 },
    );
  }

  const payload = await request.text();
  const signature = request.headers.get(GITHUB_WEBHOOK_SIGNATURE_HEADER);

  if (!verifyWebhookSignature({ payload, signature, secret })) {
    return NextResponse.json(
      { ok: false, message: "Invalid signature." },
      { status: 401 },
    );
  }

  const event = request.headers.get(GITHUB_WEBHOOK_EVENT_HEADER) ?? "unknown";

  if (event === "ping") {
    return NextResponse.json({ ok: true, event });
  }

  return NextResponse.json({ ok: true, event, handled: false });
}
