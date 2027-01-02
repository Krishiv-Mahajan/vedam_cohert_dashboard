export function requireEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env.local and set it.`,
    );
  }
  return value;
}

// NEXT_PUBLIC_* values must be read with direct property access so Next.js can
// inline them into the browser bundle.
export function getSupabaseEnv() {
  return {
    url: requireEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
    anonKey: requireEnv(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
  };
}

export interface BrevoEnv {
  apiKey: string;
  senderEmail: string;
  senderName: string;
}

/**
 * Returns Brevo transactional email configuration when configured, or null.
 * Server-only: BREVO_API_KEY must never be prefixed with NEXT_PUBLIC_.
 */
export function getOptionalBrevoEnv(): BrevoEnv | null {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  if (!apiKey || !senderEmail) {
    return null;
  }

  return {
    apiKey,
    senderEmail,
    senderName:
      process.env.BREVO_SENDER_NAME?.trim() || "Vedam Cohort Dashboard",
  };
}
