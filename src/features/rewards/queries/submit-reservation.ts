import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canAccessRewards } from "@/features/administration/utils/admin-authorization";
import { reserveInputSchema, type ReserveResult } from "../types/reservations";

/** Actor, price, terms, balance and stock are verified server-side and in SQL. */
export async function submitReservation(
  db: SupabaseClient<Database>,
  input: unknown,
): Promise<ReserveResult> {
  const parsed = reserveInputSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      code: "invalid",
      message:
        "Review the exact option and accept its terms before confirming.",
    };
  try {
    const {
      data: { user },
      error,
    } = await db.auth.getUser();
    if (error || !user)
      return {
        ok: false,
        code: "unauthenticated",
        message: "Sign in again before confirming.",
      };
    const auth = await getUserAuthorization(db, user.id);
    if (auth.error)
      return {
        ok: false,
        code: "unavailable",
        message:
          "Your eligibility could not be verified. No confirmation was sent.",
      };
    if (!canAccessRewards(auth))
      return {
        ok: false,
        code: "forbidden",
        message: "Rewards access is required.",
      };
    const { data, error: rpcError } = await db.rpc("reserve_reward_confirmed", {
      p_variant_id: parsed.data.variantId,
      p_request_id: parsed.data.requestId,
      p_expected_snapshot: parsed.data.expectedSnapshot,
    });
    if (!rpcError && typeof data === "string")
      return { ok: true, reservationId: data };
    const code = rpcError?.code;
    // Only fixed known classifications leave the server. Never emit raw SQL/errors.
    console.error("[RESERVATION_CONFIRM_FAILED]", {
      code:
        code && /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(code) ? code : "unknown",
    });
    if (code === "P6006")
      return {
        ok: false,
        code: "unavailable",
        message:
          "This stock is suspended for physical-count reconciliation. Handover and new reservations are paused; existing holds remain active until explicitly released.",
      };
    if (code === "P1901" || code === "P1902")
      return {
        ok: false,
        code: "changed",
        message:
          "The option, price or terms changed. Review the current details before trying again.",
      };
    if (code === "42501")
      return {
        ok: false,
        code: "forbidden",
        message: "This request is unavailable to your account.",
      };
    if (code === "P0001") {
      if (rpcError?.message === "Sold out")
        return {
          ok: false,
          code: "sold_out",
          message:
            "The last available unit was reserved. No VC was held for this attempt.",
        };
      if (rpcError?.message === "Insufficient available VC")
        return {
          ok: false,
          code: "insufficient_vc",
          message:
            "Your available VC is too low. No stock or VC was held for this attempt.",
        };
      if (rpcError?.message.startsWith("Blocked: policy decision"))
        return {
          ok: false,
          code: "policy_blocked",
          message:
            "The required programme policy is not approved for this reservation.",
        };
      return {
        ok: false,
        code: "unavailable",
        message:
          "This reward cannot currently be reserved by your membership. Review current availability and eligibility.",
      };
    }
    return {
      ok: false,
      code: "uncertain",
      message:
        "Confirmation could not be verified. Check this request in your history or retry with the same request ID.",
    };
  } catch {
    console.error("[RESERVATION_CONFIRM_FAILED]", { code: "unexpected" });
    return {
      ok: false,
      code: "uncertain",
      message:
        "The connection was interrupted. Check this request in your history or retry with the same request ID.",
    };
  }
}
