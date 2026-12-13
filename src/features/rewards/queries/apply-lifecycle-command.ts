import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canAccessRewards } from "@/features/administration/utils/admin-authorization";
import {
  lifecycleCommandSchema,
  type LifecycleActionResult,
} from "../types/fulfillment";
import {
  canOperateFulfillment,
  lifecycleDiagnostic,
} from "../utils/fulfillment";
export async function applyLifecycleCommand(
  db: SupabaseClient<Database>,
  input: unknown,
): Promise<LifecycleActionResult> {
  const parsed = lifecycleCommandSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      code: "invalid",
      message:
        "Review the action, required reason and acknowledgment before submitting.",
    };
  const command = parsed.data;
  try {
    const {
      data: { user },
      error,
    } = await db.auth.getUser();
    if (error || !user)
      return {
        ok: false,
        code: "unauthenticated",
        message: "Sign in before changing a reservation.",
      };
    const auth = await getUserAuthorization(db, user.id);
    if (auth.error)
      return {
        ok: false,
        code: "unavailable",
        message: "Your permissions could not be verified. No command was sent.",
      };
    const custodian = canOperateFulfillment(auth);
    const staffAction = ["ready", "fulfill", "expire", "fail"].includes(
      command.operation,
    );
    if ((staffAction && !custodian) || !canAccessRewards(auth))
      return {
        ok: false,
        code: "forbidden",
        message:
          "This operation requires the appropriate member or global custodian permission.",
      };
    let lookup = db
      .from("reward_reservations")
      .select("id,user_id")
      .eq("id", command.reservationId);
    // Member commands stay explicitly own-scoped, even when RLS is broader for staff.
    if (!custodian || command.operation === "substitute")
      lookup = lookup.eq("user_id", user.id);
    const { data: reservation, error: readError } = await lookup.maybeSingle();
    if (readError) {
      lifecycleDiagnostic("command_scope", readError);
      return {
        ok: false,
        code: "unavailable",
        message: "The reservation could not be verified. No command was sent.",
      };
    }
    if (!reservation)
      return {
        ok: false,
        code: "not_found",
        message: "This reservation is unavailable to your account.",
      };
    if (command.operation === "fulfill" && reservation.user_id === user.id)
      return {
        ok: false,
        code: "forbidden",
        message: "Another custodian must fulfill your reservation.",
      };
    let response: {
      data: unknown;
      error: { code: string; message: string } | null;
    };
    if (command.operation === "ready")
      response = await db.rpc("mark_reservation_ready", {
        p_reservation_id: command.reservationId,
      });
    else if (command.operation === "fulfill")
      response = await db.rpc("fulfill_reservation", {
        p_reservation_id: command.reservationId,
        p_verification_note: command.verificationNote,
        p_verified_variant_id: command.verifiedVariantId,
        p_member_acknowledged: command.memberAcknowledged,
      });
    else if (command.operation === "substitute")
      response = await db.rpc("agree_to_substitute", {
        p_reservation_id: command.reservationId,
        p_substitute_variant_id: command.substituteVariantId,
        p_expected_consent_version: command.expectedConsentVersion,
      });
    else
      response = await db.rpc("release_reservation", {
        p_reservation_id: command.reservationId,
        p_reason: command.reason,
        p_outcome:
          command.operation === "cancel"
            ? "cancelled"
            : command.operation === "expire"
              ? "expired"
              : "failed",
      });
    if (
      !response.error &&
      command.operation === "fulfill" &&
      (typeof response.data !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          response.data,
        ))
    ) {
      lifecycleDiagnostic("unverified_handover_response");
      return {
        ok: false,
        code: "uncertain",
        message:
          "A debit reference could not be verified. Refresh the receipt before retrying.",
      };
    }
    if (!response.error)
      return {
        ok: true,
        ...(typeof response.data === "string"
          ? { debitId: response.data }
          : {}),
      };
    lifecycleDiagnostic(command.operation, response.error);
    const code = response.error.code;
    if (code === "42501")
      return {
        ok: false,
        code: "forbidden",
        message: "The database did not authorize this operation.",
      };
    if (code === "22023")
      return {
        ok: false,
        code: "invalid",
        message:
          "A valid reason or verified handover acknowledgment is required.",
      };
    if (code === "P4006")
      return {
        ok: false,
        code: "changed",
        message:
          "Your substitute agreement changed. Refresh the reservation and explicitly reconfirm the current choice.",
      };
    if (code === "P6006")
      return {
        ok: false,
        code: "unavailable",
        message:
          "This stock is suspended for physical-count reconciliation. Handover and new reservations are paused; existing holds remain active until explicitly released.",
      };
    if (code === "P4005")
      return {
        ok: false,
        code: "changed",
        message:
          "The handover option changed. Refresh the receipt, verify the current option and reconfirm acknowledgment before handing it over.",
      };
    if (code === "P4001")
      return {
        ok: false,
        code: "changed",
        message:
          "The reservation state changed. Refresh the record before continuing.",
      };
    if (code === "P4002")
      return {
        ok: false,
        code: "expired",
        message:
          "Check the recorded deadline. An expired hold must be released before a new reservation; it cannot be handed over.",
      };
    if (code === "P4003")
      return {
        ok: false,
        code: "hold_invalid",
        message:
          "The hold needs reconciliation. No stock or ledger changes were committed by this attempt.",
      };
    if (code === "P4004")
      return {
        ok: false,
        code: "substitute_unavailable",
        message:
          "The agreed option is no longer available. The original reservation and hold are unchanged by this attempt.",
      };
    return {
      ok: false,
      code: "uncertain",
      message:
        "The outcome could not be verified. Refresh the record before retrying the same operation.",
    };
  } catch (error) {
    lifecycleDiagnostic(command.operation, error);
    return {
      ok: false,
      code: "uncertain",
      message:
        "The response was interrupted. Refresh the record before retrying the same operation.",
    };
  }
}
