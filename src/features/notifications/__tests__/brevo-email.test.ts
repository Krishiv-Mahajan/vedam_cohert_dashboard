import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildNotificationEmailContent,
  sendBrevoEmail,
} from "@/features/notifications/utils/brevo-email";

describe("brevo-email utilities", () => {
  it("escapes HTML and builds deep link action button", () => {
    const content = buildNotificationEmailContent({
      title: "Mission <01> Published",
      body: "Line 1\nLine 2 & more",
      deepLink: "/app/missions",
      appOrigin: "https://dashboard.vedam.org/",
    });

    assert.equal(content.subject, "Mission <01> Published");
    assert.ok(
      content.textContent.includes("https://dashboard.vedam.org/app/missions"),
    );
    assert.ok(content.htmlContent.includes("Mission &lt;01&gt; Published"));
    assert.ok(content.htmlContent.includes("Line 1<br />Line 2 &amp; more"));
    assert.ok(
      content.htmlContent.includes(
        'href="https://dashboard.vedam.org/app/missions"',
      ),
    );
  });

  it("sends POST payload to Brevo v3 SMTP endpoint with api-key header", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(JSON.stringify({ messageId: "<msg-123>" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    };

    const result = await sendBrevoEmail(
      {
        apiKey: "xkeysib-test",
        senderEmail: "updates@vedam.org",
        senderName: "Vedam Cohort",
      },
      {
        toEmail: "student@vedam.org",
        toName: "Aarav",
        subject: "Cohort Update",
        textContent: "Hello",
        htmlContent: "<p>Hello</p>",
      },
      mockFetch,
    );

    assert.equal(result.ok, true);
    assert.equal(result.messageId, "<msg-123>");
    assert.equal(capturedUrl, "https://api.brevo.com/v3/smtp/email");
    assert.equal(capturedInit?.method, "POST");
    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers["api-key"], "xkeysib-test");
  });

  it("returns ok: false with error message when Brevo returns non-2xx", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response("Unauthorized", { status: 401, statusText: "Unauthorized" });

    const result = await sendBrevoEmail(
      {
        apiKey: "bad-key",
        senderEmail: "updates@vedam.org",
        senderName: "Vedam Cohort",
      },
      {
        toEmail: "student@vedam.org",
        subject: "Cohort Update",
        textContent: "Hello",
        htmlContent: "<p>Hello</p>",
      },
      mockFetch,
    );

    assert.equal(result.ok, false);
    assert.ok(result.error?.includes("401"));
  });
});
