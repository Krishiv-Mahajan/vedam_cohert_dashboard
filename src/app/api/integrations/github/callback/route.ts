import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  GITHUB_OAUTH_STATE_COOKIE,
  GitHubConnectError,
  buildResultRedirect,
  exchangeCodeForToken,
  readGitHubIdentity,
  readGitHubOAuthCredentials,
  statesMatch,
} from "@/features/contributions/integrations/github/oauth";

export const runtime = "nodejs";

const PROFILE_PATH = "/settings/profile";

/**
 * Completes the Connect GitHub handshake.
 *
 * Order matters: the state is checked before the code is spent, the code is
 * exchanged server-side so the client secret never reaches the browser, and the
 * token is used once to read the immutable GitHub user id and then dropped.
 *
 * The account row is written with the service-role client because RLS gives
 * members read-only access to their own GitHub links: a member cannot insert the
 * row that proves their identity, which is the point. The row is still checked by
 * the table's own guard, so the write is refused while decision D08 is open, and
 * the member is told that plainly rather than being shown a database error.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = requestUrl.origin;
  const fail = (code: string) =>
    NextResponse.redirect(buildResultRedirect(origin, PROFILE_PATH, code));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(
      `${origin}/login?returnTo=${encodeURIComponent(PROFILE_PATH)}`,
    );
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(GITHUB_OAUTH_STATE_COOKIE)?.value;
  const receivedState = requestUrl.searchParams.get("state");

  if (!statesMatch(expectedState ?? "", receivedState)) {
    return fail("state_mismatch");
  }

  if (requestUrl.searchParams.get("error")) {
    return fail("denied");
  }

  const code = requestUrl.searchParams.get("code");

  if (!code) {
    return fail("exchange_failed");
  }

  const credentials = readGitHubOAuthCredentials();

  if (!credentials) {
    return fail("not_configured");
  }

  const redirectUri = `${origin}/api/integrations/github/callback`;

  try {
    const accessToken = await exchangeCodeForToken({
      code,
      clientId: credentials.clientId,
      clientSecret: credentials.clientSecret,
      redirectUri,
    });

    const identity = await readGitHubIdentity({ accessToken });

    const admin = createAdminClient();

    // D08 gates the row itself. Reading it first turns the refusal into a
    // sentence the member can act on, and the insert below still enforces it.
    const { data: decision } = await admin
      .from("policy_decisions")
      .select("status")
      .eq("code", "D08")
      .maybeSingle();

    if (decision?.status !== "resolved") {
      return fail("pending_approval");
    }

    const { error: linkError } = await admin.from("github_accounts").insert({
      user_id: user.id,
      github_user_id: identity.githubUserId,
      login: identity.login,
      status: "active",
    });

    if (linkError) {
      if (linkError.code === "23505") {
        return fail("duplicate");
      }

      if (linkError.message.includes("D08")) {
        return fail("pending_approval");
      }

      console.error("GitHub account link failed", linkError.code);
      return fail("failed");
    }

    const response = NextResponse.redirect(
      buildResultRedirect(origin, PROFILE_PATH, "connected"),
    );
    response.cookies.delete(GITHUB_OAUTH_STATE_COOKIE);
    return response;
  } catch (error) {
    if (error instanceof GitHubConnectError) {
      return fail(error.failure);
    }

    console.error("GitHub connect failed");
    return fail("failed");
  }
}
