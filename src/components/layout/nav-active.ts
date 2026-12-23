/**
 * Returns whether a single navigation href matches the current pathname.
 */
function matchesNavHref(pathname: string, href: string): boolean {
  if (href === "/welcome" || href === "/app") return pathname === href;
  if (href === "/settings/profile") {
    return pathname === "/settings" || pathname.startsWith("/settings/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Resolves the single most specific (longest href) active nav item for a pathname.
 */
export function resolveActiveNavHref(
  pathname: string | null,
  items: readonly { href: string }[],
): string | null {
  if (!pathname) return null;

  let bestHref: string | null = null;
  for (const { href } of items) {
    if (!matchesNavHref(pathname, href)) continue;
    if (!bestHref || href.length > bestHref.length) {
      bestHref = href;
    }
  }
  return bestHref;
}
