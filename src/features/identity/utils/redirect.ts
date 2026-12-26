/**
 * Validates and sanitizes a post-auth redirect target to prevent open redirect vulnerabilities.
 * Only relative paths starting with a single '/' without protocol-relative slashes or backslashes are permitted.
 */
export function sanitizeRedirectPath(path: string | null | undefined): string {
  if (!path) return "/welcome";
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("\r") ||
    path.includes("\n")
  ) {
    return "/welcome";
  }
  return path;
}

/**
 * Checks whether a sanitized redirect path corresponds strictly to the legitimate admissions route.
 * Prospective applicants who are authenticated via Google but not yet enrolled in a cohort
 * or granted a staff role are permitted to access only this destination.
 *
 * Strict pathname validation ensures /apply-evil, /application, /apply/unapproved, etc. are rejected.
 */
export function isAdmissionsRoute(
  targetPath: string | null | undefined,
): boolean {
  if (!targetPath) return false;
  if (
    !targetPath.startsWith("/") ||
    targetPath.startsWith("//") ||
    targetPath.includes("\\")
  ) {
    return false;
  }
  try {
    const url = new URL(targetPath, "http://localhost");
    const normalized = url.pathname.replace(/\/+$/, "");
    return normalized === "/apply";
  } catch {
    return false;
  }
}

export interface CallbackDecisionParams {
  isAuthorized: boolean;
  destination: string | null | undefined;
}

/**
 * Determines the authoritative redirect target for post-OAuth callback flows.
 *
 * Rules:
 * 1. Sanitizes the destination to eliminate open redirects, protocol-relative URLs, and CRLF injection.
 * 2. If the user is authorized (enrolled student or permitted staff member), permits the sanitized destination.
 * 3. If the user is un-enrolled (applicant), permits access ONLY if the destination is strictly the admissions route (/apply).
 * 4. All other un-enrolled attempts (including /welcome, /settings, /admin, and tampered URLs) redirect to /access-denied.
 */
export function determineCallbackRedirect(
  params: CallbackDecisionParams,
): string {
  const sanitized = sanitizeRedirectPath(params.destination);

  if (params.isAuthorized) {
    return sanitized;
  }

  if (isAdmissionsRoute(sanitized)) {
    return sanitized;
  }

  return "/access-denied";
}

/**
 * Internal route prefixes requiring active authentication and membership/role verification.
 */
export const PROTECTED_ROUTE_PREFIXES = [
  "/welcome",
  "/dashboard",
  "/onboarding",
  "/settings",
  "/approvals",
  "/reporting",
  "/notifications",
  "/support",
  "/app",
  "/work",
  "/admin",
  "/rewards",
  "/alumni",
] as const;

/**
 * Validates whether a given request pathname is a protected internal route
 * requiring authenticated session validation.
 *
 * Matches exact path (e.g. `/rewards`, `/alumni`) or nested subpaths (`/rewards/vouchers`, `/alumni/directory`),
 * while preventing overmatching on sibling prefixes (e.g. `/rewards-public`, `/alumni-showcase`).
 */
export function isProtectedPath(pathname: string): boolean {
  if (!pathname || !pathname.startsWith("/")) return false;
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
