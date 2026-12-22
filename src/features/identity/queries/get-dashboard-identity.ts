import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "./get-user-authorization";

// React shares this promise only within one Server Component render.
// Mutations and OAuth callbacks must continue to read fresh authorization.
export const getVerifiedUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  return error ? null : user;
});

export const getDashboardIdentity = cache(async () => {
  const user = await getVerifiedUser();
  if (!user) return null;
  const supabase = await createClient();

  const authResult = await getUserAuthorization(supabase, user.id);
  return { user, authResult, supabase };
});
