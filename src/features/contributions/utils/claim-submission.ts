import { z } from "zod";

export const LINKED_ISSUE_URL_MAX_LENGTH = 500;
export const LINKED_ISSUE_URL_ERROR =
  "Linked issue URL must be an https://github.com/<owner>/<repo>/issues/<number> or /pull/<number> link.";

const LINKED_GITHUB_ITEM_PATH_RE =
  /^\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/(?:issues|pull)\/([1-9]\d*)\/?$/;

const CLAIM_NOTE_MAX_LENGTH = 10000;

const optionalNote = z
  .string()
  .trim()
  .max(CLAIM_NOTE_MAX_LENGTH, "Notes must be 10,000 characters or fewer.")
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null));

const rawFileContributionClaimSchema = z.object({
  pullRequestId: z.uuid("Invalid pull request identifier."),
  issueUrl: z.string().trim().optional(),
  issueContext: optionalNote,
  testNotes: optionalNote,
  attributionNotes: optionalNote,
});

export interface ParsedFileContributionClaimInput {
  pullRequestId: string;
  issueContext: string;
  testNotes: string | null;
  attributionNotes: string | null;
}

/**
 * Validates that a linked issue URL is an HTTPS GitHub issue or pull request
 * link in a repository with no embedded credentials or trailing sub-path.
 */
export function parseLinkedGitHubIssueUrl(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > LINKED_ISSUE_URL_MAX_LENGTH) {
    return null;
  }

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") {
      return null;
    }
    if (url.username.length > 0 || url.password.length > 0) {
      return null;
    }
    const host = url.hostname.toLowerCase();
    if (host !== "github.com" && host !== "www.github.com") {
      return null;
    }
    if (!LINKED_GITHUB_ITEM_PATH_RE.test(url.pathname)) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function formatStoredIssueContext(
  validUrl: string,
  summary: string | null,
): string {
  return summary ? `Issue: ${validUrl}\n\n${summary}` : `Issue: ${validUrl}`;
}

export function parseFileContributionClaimInput(
  input: unknown,
):
  | { ok: true; data: ParsedFileContributionClaimInput }
  | { ok: false; message: string } {
  const parsed = rawFileContributionClaimSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid claim details.",
    };
  }

  let formattedIssueContext: string;

  if (parsed.data.issueUrl !== undefined) {
    const validUrl = parseLinkedGitHubIssueUrl(parsed.data.issueUrl);
    if (!validUrl) {
      return { ok: false, message: LINKED_ISSUE_URL_ERROR };
    }
    formattedIssueContext = formatStoredIssueContext(
      validUrl,
      parsed.data.issueContext,
    );
  } else {
    const rawContext = parsed.data.issueContext ?? "";
    const match = rawContext.match(
      /^Issue:\s*([^\r\n]*)(?:[\r\n]+([\s\S]*))?$/i,
    );
    const validUrl = match ? parseLinkedGitHubIssueUrl(match[1]) : null;
    if (!validUrl) {
      return { ok: false, message: LINKED_ISSUE_URL_ERROR };
    }
    const summary =
      match?.[2] && match[2].trim().length > 0 ? match[2].trim() : null;
    formattedIssueContext = formatStoredIssueContext(validUrl, summary);
  }

  if (formattedIssueContext.length > CLAIM_NOTE_MAX_LENGTH) {
    return {
      ok: false,
      message: "Notes must be 10,000 characters or fewer.",
    };
  }

  return {
    ok: true,
    data: {
      pullRequestId: parsed.data.pullRequestId,
      issueContext: formattedIssueContext,
      testNotes: parsed.data.testNotes,
      attributionNotes: parsed.data.attributionNotes,
    },
  };
}
