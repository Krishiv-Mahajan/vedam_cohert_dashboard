"use server";

import type { ReserveBenefitInput } from "../types/benefits";
import type { ReserveResult } from "../types/reservations";
import { reserveReward } from "./reserve-reward";

export interface ReserveBenefitActionResult {
  success: boolean;
  reservationId?: string;
  error?: string;
  code?: Extract<ReserveResult, { ok: false }>["code"];
}

export async function reserveFutureBenefit(
  input: ReserveBenefitInput,
): Promise<ReserveBenefitActionResult> {
  const result = await reserveReward(input);
  return result.ok
    ? { success: true, reservationId: result.reservationId }
    : { success: false, error: result.message, code: result.code };
}
