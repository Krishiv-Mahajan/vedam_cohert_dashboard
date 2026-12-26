import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import { getRepositoriesGovernanceWithClient } from "./get-repositories-governance";
import type {
  ActiveRoleGrantRef,
  RepositoryGovernanceData,
} from "../types/issues";

/** The staff-only routes send an unauthorized visitor here, like every other. */
export const ACCESS_DENIED_PATH = "/access-denied";

export type StaffGovernanceAccess =
  | { kind: "redirect"; to: typeof ACCESS_DENIED_PATH }
  | { kind: "render"; data: RepositoryGovernanceData };

/**
 * Decides what the staff repository governance page does for this member.
 *
 * A member without an active technical_lead, verification_lead or track_lead
 * grant is sent to the shared access-denied page, the same as every other staff
 * route under /work and /settings. The page used to render an in-page denial
 * instead, which read as a broken page rather than a refusal and left the URL
 * looking like a staff area the member had reached.
 *
 * The permissions come from the governance query itself, so the page and the
 * workspace cannot disagree about who may see it, and a member without the
 * grant never causes a governance read.
 */
export async function resolveStaffGovernanceAccess(options: {
  supabase: SupabaseClient<Database>;
  activeRoles: ActiveRoleGrantRef[];
  loadGovernance?: typeof getRepositoriesGovernanceWithClient;
}): Promise<StaffGovernanceAccess> {
  const {
    supabase,
    activeRoles,
    loadGovernance = getRepositoriesGovernanceWithClient,
  } = options;

  const data = await loadGovernance(supabase, activeRoles);

  if (!data.permissions.canAccessW05) {
    return { kind: "redirect", to: ACCESS_DENIED_PATH };
  }

  return { kind: "render", data };
}
