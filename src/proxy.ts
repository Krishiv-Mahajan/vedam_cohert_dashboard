import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { rewardLoginReturnTo } from "@/features/rewards/utils/fulfillment";
import type { Database } from "@/types/database";
import { isProtectedPath } from "@/features/identity/utils/redirect";

/**
 * Next.js 16 Proxy for session handling and cookie refresh.
 * Executes on matching requests before route rendering.
 *
 * Enforces session validity and cookie refresh via @supabase/ssr.
 * Detailed database-backed authorization (getUserAuthorization) is enforced
 * in server-side layouts/routes to avoid excessive database overhead in the proxy.
 */
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // If Supabase env vars are not configured yet, allow requests to proceed without failing
  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  // Verify the JWT and refresh cookies. With asymmetric keys, a cached
  // signing key avoids an Auth round trip. The dashboard still calls getUser()
  // for current account state before checking database permissions.
  const { data, error: claimsError } = await supabase.auth.getClaims();

  const pathname = request.nextUrl.pathname;

  // If session is missing or invalid on a protected route, redirect to /login
  if ((claimsError || !data?.claims.sub) && isProtectedPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    redirectUrl.searchParams.set(
      "returnTo",
      rewardLoginReturnTo(pathname, request.nextUrl.searchParams),
    );

    const redirectResponse = NextResponse.redirect(redirectUrl);

    // Forward any refreshed, cleared or set cookies on redirect
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value, cookie);
    });

    return redirectResponse;
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public assets with extensions (.svg, .png, .jpg, .jpeg, .gif, .webp)
     */
    "/((?!_next/static|_next/image|favicon.ico|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
