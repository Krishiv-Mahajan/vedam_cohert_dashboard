import { NextResponse } from "next/server";

import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import {
  GITHUB_FAILURE_STATUS,
  GitHubIngestionError,
  ingestPullRequestInputSchema,
} from "@/features/contributions/types/pull-requests";
import { recordPullRequest } from "@/features/contributions/integrations/github/record-pull-request";
import { parsePullRequestUrl } from "@/features/contributions/integrations/github/parse-pr-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Records one GitHub pull request as contribution evidence (F12).
 *
 * This is the first route handler in the application, so it stays deliberately
 * thin: session check, access check, input check, then two calls into the
 * contributions feature. Every error it returns is a plain sentence, because
 * the caller is a learner pasting a URL.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      {
        ok: false,
        code: "unauthorized",
        message: "Sign in to record a pull request.",
      },
      { status: 401 },
    );
  }

  const authorization = await getUserAuthorization(supabase, user.id);

  if (authorization.error) {
    return NextResponse.json(
      {
        ok: false,
        code: "unavailable",
        message: "Could not verify your access just now. Try again.",
      },
      { status: 503 },
    );
  }

  if (!authorization.isAuthorized) {
    return NextResponse.json(
      {
        ok: false,
        code: "forbidden",
        message:
          "Only cohort members and authorized staff can record pull requests.",
      },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_url",
        message: "Paste a GitHub pull request URL.",
      },
      { status: 400 },
    );
  }

  const parsed = ingestPullRequestInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_url",
        message:
          parsed.error.issues[0]?.message ?? "Paste a GitHub pull request URL.",
      },
      { status: 400 },
    );
  }

  const reference = parsePullRequestUrl(parsed.data.url);
  if (!reference) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_url",
        message: "That does not look like a GitHub pull request URL.",
      },
      { status: 400 },
    );
  }

  try {
    const admin = createAdminClient();
    const outcome = await recordPullRequest({
      supabase,
      admin,
      actorId: user.id,
      reference,
    });

    if (outcome.kind === "unavailable") {
      return NextResponse.json(
        {
          ok: false,
          code: "unavailable",
          message: "Could not record the pull request just now. Try again.",
        },
        { status: 503 },
      );
    }

    if (outcome.kind === "rate_limited") {
      return NextResponse.json(
        {
          ok: false,
          code: "rate_limited",
          message:
            "You have submitted a lot of pull requests in the last hour. Try again later.",
        },
        { status: 429 },
      );
    }

    return NextResponse.json({
      ok: true,
      pullRequestId: outcome.pullRequestId,
      repositoryId: outcome.repositoryId,
      number: outcome.resolved.number,
      title: outcome.resolved.title,
      htmlUrl: outcome.resolved.htmlUrl,
      state: outcome.resolved.state,
      linkedIssue: outcome.linkedIssue,
      rateLimit: outcome.rateLimit,
    });
  } catch (error) {
    if (error instanceof GitHubIngestionError) {
      return NextResponse.json(
        { ok: false, code: error.failure, message: error.message },
        { status: GITHUB_FAILURE_STATUS[error.failure] },
      );
    }

    console.error("Pull request ingestion failed", error);
    return NextResponse.json(
      {
        ok: false,
        code: "unavailable",
        message: "Could not record that pull request. Try again in a moment.",
      },
      { status: 500 },
    );
  }
}
