import { createClient } from "@/lib/supabase/server";
import type { MemberWalletBalance } from "../types/benefits";

/**
 * Retrieves the current authenticated user's wallet balance.
 */
export async function getMemberWallet(): Promise<{
  data: MemberWalletBalance | null;
  error?: string;
}> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { data: null };
    }

    const { data: balance, error: balanceError } = await supabase
      .from("wallet_balances")
      .select("wallet_id, vc_posted, vc_held, vc_available")
      .eq("user_id", user.id)
      .maybeSingle();

    if (balanceError || !balance) {
      return { data: null, error: balanceError?.message };
    }

    return {
      data: {
        walletId: balance.wallet_id,
        vcPosted: Number(balance.vc_posted ?? 0),
        vcHeld: Number(balance.vc_held ?? 0),
        vcAvailable: Number(balance.vc_available ?? 0),
      },
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load wallet balance";
    return { data: null, error: message };
  }
}
