"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signOut(): Promise<string> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      return "Could not sign out. Please try again.";
    }
  } catch {
    return "Could not sign out. Please try again.";
  }

  redirect("/login");
}
