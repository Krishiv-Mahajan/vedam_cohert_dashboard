import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { determineCallbackRedirect } from "@/features/identity/utils/redirect";

function resolvePublicOrigin(request: Request, requestUrl: URL): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost && process.env.NODE_ENV !== "development") {
    const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
    return `${forwardedProto}://${forwardedHost}`;
  }
  return requestUrl.origin;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const oauthError = requestUrl.searchParams.get("error");
  const origin = resolvePublicOrigin(request, requestUrl);

  if (oauthError || !code) {
    return NextResponse.redirect(`${origin}/login?error=not_registered`);
  }

  const supabase = await createClient();
  const { error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(`${origin}/login?error=not_registered`);
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.redirect(`${origin}/login?error=not_registered`);
  }

  // Verify user authorization against cohort memberships and staff role grants
  try {
    let authResult = await getUserAuthorization(supabase, user.id);

    if (!authResult.error && !authResult.isAuthorized) {
      const { error: provisioningError } = await supabase.rpc(
        "provision_roster_membership",
      );
      if (provisioningError) {
        return NextResponse.redirect(`${origin}/access-denied`);
      }
      authResult = await getUserAuthorization(supabase, user.id);
    }

    if (authResult.error) {
      // Internal database query failure: log safely and redirect without exposing internal details
      console.error(
        "[AUTH_CALLBACK_ERROR] Database error verifying user authorization",
      );
      return NextResponse.redirect(`${origin}/login?error=not_registered`);
    }

    const next =
      requestUrl.searchParams.get("next") ||
      requestUrl.searchParams.get("returnTo");

    const destination = determineCallbackRedirect({
      isAuthorized: authResult.isAuthorized,
      destination: next,
    });

    return NextResponse.redirect(`${origin}${destination}`);
  } catch {
    console.error("[AUTH_CALLBACK_UNHANDLED_ERROR]");
    return NextResponse.redirect(`${origin}/login?error=not_registered`);
  }
}
