import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canAccessRewards } from "@/features/administration/utils/admin-authorization";

/** The wallet uses the same Rewards capability gate as its parent route.
 * Dashboard admission alone does not grant access to this feature. */
export async function getWalletAccess(
  supabase: SupabaseClient<Database>,
): Promise<"allowed" | "unauthenticated" | "forbidden" | "unavailable"> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return "unauthenticated";
  const auth = await getUserAuthorization(supabase, user.id);
  if (auth.error) return "unavailable";
  return canAccessRewards(auth) ? "allowed" : "forbidden";
}
