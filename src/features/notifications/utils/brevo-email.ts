import "server-only";

import type { BrevoEnv } from "@/config/env";

export interface SendBrevoEmailInput {
  toEmail: string;
  toName?: string | null;
  subject: string;
  textContent: string;
  htmlContent: string;
}

export interface SendBrevoEmailResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

const BREVO_SMTP_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Formats an announcement notification into plain text + safe HTML email content.
 */
export function buildNotificationEmailContent(params: {
  title: string;
  body: string;
  deepLink?: string | null;
  appOrigin?: string;
}): { subject: string; textContent: string; htmlContent: string } {
  const safeTitle = escapeHtml(params.title);
  const safeBody = escapeHtml(params.body).replaceAll("\n", "<br />");
  const actionUrl =
    params.deepLink && params.appOrigin
      ? `${params.appOrigin.replace(/\/+$/, "")}${params.deepLink}`
      : null;

  const textLines = [params.title, "", params.body];
  if (actionUrl) {
    textLines.push("", `Open in Vedam Dashboard: ${actionUrl}`);
  }

  const actionHtml = actionUrl
    ? `<p style="margin-top:20px;"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:10px 18px;background:#8A18FF;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">View in Dashboard</a></p>`
    : "";

  const htmlContent = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0d1b23;background:#ffffff;border:1px solid #e4e0ee;border-radius:12px;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#6c00ce;">Vedam Cohort Update</p>
      <h2 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#0d1b23;">${safeTitle}</h2>
      <p style="margin:0;font-size:15px;line-height:1.6;color:#334155;">${safeBody}</p>
      ${actionHtml}
      <hr style="margin:24px 0;border:none;border-top:1px solid #e4e0ee;" />
      <p style="margin:0;font-size:12px;color:#64748b;">You are receiving this because you opted in to optional email updates in Settings.</p>
    </div>
  `.trim();

  return {
    subject: params.title,
    textContent: textLines.join("\n"),
    htmlContent,
  };
}

/**
 * Sends a single transactional email via Brevo's REST API (300/day free tier).
 */
export async function sendBrevoEmail(
  env: BrevoEnv,
  input: SendBrevoEmailInput,
  fetchImpl: typeof fetch = fetch,
): Promise<SendBrevoEmailResult> {
  try {
    const response = await fetchImpl(BREVO_SMTP_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": env.apiKey,
      },
      body: JSON.stringify({
        sender: {
          email: env.senderEmail,
          name: env.senderName,
        },
        to: [
          {
            email: input.toEmail,
            ...(input.toName ? { name: input.toName } : {}),
          },
        ],
        subject: input.subject,
        textContent: input.textContent,
        htmlContent: input.htmlContent,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      return {
        ok: false,
        error: `Brevo API error (${response.status}): ${errorText || response.statusText}`,
      };
    }

    const payload = (await response.json().catch(() => null)) as {
      messageId?: string;
    } | null;

    return {
      ok: true,
      messageId: payload?.messageId,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unexpected error calling Brevo API.",
    };
  }
}
