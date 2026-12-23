import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { buildResultRedirect } from "@/features/contributions/integrations/github/oauth";

export const runtime = "nodejs";

const PROFILE_PATH = "/settings/profile";
const UNLINK_REASON = "Member disconnected the GitHub account.";

/**
 * Disconnects the caller's GitHub account.
 *
 * Links are immutable, so this ends the current row rather than editing it: the
 * guard on the table refuses a change of user or GitHub id and expects an unlink
 * followed by a link. Ending the row also keeps the history, because a claim
 * already attributed to that GitHub account still needs to resolve to a person.
 *
 * Written with the service-role client for the same reason the link is: members
 * hold read-only access to their own GitHub rows, and the row is the proof of
 * identity. The account is looked up by the session's user id, never by an id
 * from the request, so one member cannot disconnect another.
 */
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const fail = (code: string) =>
    NextResponse.redirect(buildResultRedirect(origin, PROFILE_PATH, code), 303);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(
      `${origin}/login?returnTo=${encodeURIComponent(PROFILE_PATH)}`,
      303,
    );
  }

  const admin = createAdminClient();

  const { data: linked, error: readError } = await admin
    .from("github_accounts")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(1);

  if (readError) {
    console.error("GitHub unlink lookup failed", readError.code);
    return fail("failed");
  }

  if (!linked || linked.length === 0) {
    return fail("not_linked");
  }

  const { error: unlinkError } = await admin
    .from("github_accounts")
    .update({
      status: "unlinked",
      unlinked_at: new Date().toISOString(),
      unlink_reason: UNLINK_REASON,
    })
    .eq("id", linked[0].id)
    .eq("user_id", user.id);

  if (unlinkError) {
    console.error("GitHub unlink failed", unlinkError.code);
    return fail("failed");
  }

  return fail("unlinked");
}
