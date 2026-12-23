import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import {
  GITHUB_OAUTH_STATE_COOKIE,
  GITHUB_OAUTH_STATE_MAX_AGE_SECONDS,
  buildAuthorizeUrl,
  buildResultRedirect,
  createOAuthState,
  readGitHubOAuthCredentials,
  safeReturnPath,
} from "@/features/contributions/integrations/github/oauth";

export const runtime = "nodejs";

/**
 * Starts the Connect GitHub handshake.
 *
 * The member is sent to GitHub with a single-use state that is also stored in an
 * HttpOnly cookie, so the callback can tell a real return from a crafted one.
 * Nothing is written here: the account row is only created once GitHub has told
 * us which account signed in.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = requestUrl.origin;
  const returnTo = safeReturnPath(requestUrl.searchParams.get("returnTo"));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(
      `${origin}/login?returnTo=${encodeURIComponent(returnTo)}`,
    );
  }

  const credentials = readGitHubOAuthCredentials();

  if (!credentials) {
    return NextResponse.redirect(
      buildResultRedirect(origin, returnTo, "not_configured"),
    );
  }

  const { data: linked } = await supabase
    .from("github_accounts")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(1);

  if (linked && linked.length > 0) {
    return NextResponse.redirect(
      buildResultRedirect(origin, returnTo, "already_linked"),
    );
  }

  const state = createOAuthState();
  const redirectUri = `${origin}/api/integrations/github/callback`;

  const response = NextResponse.redirect(
    buildAuthorizeUrl({
      clientId: credentials.clientId,
      redirectUri,
      state,
    }),
  );

  response.cookies.set({
    name: GITHUB_OAUTH_STATE_COOKIE,
    value: state,
    httpOnly: true,
    sameSite: "lax",
    secure: requestUrl.protocol === "https:",
    path: "/api/integrations/github",
    maxAge: GITHUB_OAUTH_STATE_MAX_AGE_SECONDS,
  });

  return response;
}
