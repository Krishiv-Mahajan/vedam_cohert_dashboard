// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

/**
 * Validates and normalizes an internal same-origin relative path.
 * Rejects control characters (tabs, newlines), backslashes, protocol-relative URLs (//),
 * dot-segment bypasses (e.g. /a/..//evil.com), and any external origin.
 */
export function normalizeSafeInternalPath(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (CONTROL_CHARS_REGEX.test(trimmed) || trimmed.includes("\\")) {
    return null;
  }

  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, "https://vedam.local");
    if (parsed.origin !== "https://vedam.local") {
      return null;
    }
    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (
      CONTROL_CHARS_REGEX.test(normalized) ||
      !normalized.startsWith("/") ||
      normalized.startsWith("//") ||
      normalized.startsWith("/\\")
    ) {
      return null;
    }
    if (
      new URL(normalized, "https://vedam.local").origin !==
      "https://vedam.local"
    ) {
      return null;
    }
    return normalized;
  } catch {
    return null;
  }
}
