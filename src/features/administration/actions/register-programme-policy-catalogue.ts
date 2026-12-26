"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";

export async function registerProgrammePolicyCatalogue(): Promise<
  { success: true; registered: number } | { success: false; error: string }
> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const actorId = data?.claims.sub;
  if (error || !actorId)
    return { success: false, error: "Authentication required." };

  const authorization = await getUserAuthorization(supabase, actorId);
  if (
    !authorization.isAuthorized ||
    !authorization.activeRoles.some(
      (grant) => grant.role === "governance" && grant.scope_type === "global",
    )
  )
    return { success: false, error: "Global governance is required." };

  const { data: registered, error: registrationError } = await supabase.rpc(
    "register_programme_policy_catalogue",
  );
  if (registrationError || registered === null) {
    return {
      success: false,
      error: "Policy catalogue could not be registered. Try again.",
    };
  }
  revalidatePath("/settings/policies");
  revalidatePath("/policies");
  return { success: true, registered };
}
