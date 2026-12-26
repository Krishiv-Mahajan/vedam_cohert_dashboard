import { getVerifiedUser } from "./get-dashboard-identity";
import { createClient } from "@/lib/supabase/server";
import type { SessionInfo } from "../types/preferences";

export interface SessionsOverviewResponse {
  currentSession: SessionInfo | null;
  providerNotice: {
    supported: boolean;
    revocationSupported: boolean;
    deviceListSupported: boolean;
    notice: string;
  };
}

/**
 * Retrieves the current user's authenticated session overview.
 *
 * Audited Provider Capabilities:
 * - Supabase Auth (GoTrue) provides the active authenticated session details.
 * - Hardware enumeration (device names, remote IP lists) is NOT exposed by the provider to client apps.
 * - Revoking all other sessions via GoTrue `signOut({ scope: 'others' })` IS supported.
 * - Global revocation via `signOut({ scope: 'global' })` IS supported.
 */
export async function getUserSessions(): Promise<SessionsOverviewResponse> {
  const supabase = await createClient();

  const user = await getVerifiedUser();

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const providerNotice = {
    supported: true,
    revocationSupported: true,
    deviceListSupported: false,
    notice:
      "Supabase Auth manages token-based sessions. Individual hardware device names and remote IP logs are not exposed by the provider. You can securely revoke all other active sessions across any other devices using the cryptographic revocation control below.",
  };

  if (!user) {
    return {
      currentSession: null,
      providerNotice,
    };
  }

  const currentSession: SessionInfo = {
    id: session?.access_token
      ? "sess_" + user.id.slice(0, 8)
      : "current_session",
    email: user.email || "",
    provider: user.app_metadata?.provider || "google",
    lastSignInAt: user.last_sign_in_at || user.created_at,
    createdAt: user.created_at,
    isCurrent: true,
    expiresAt: session?.expires_at
      ? new Date(session.expires_at * 1000).toISOString()
      : null,
  };

  return {
    currentSession,
    providerNotice,
  };
}
