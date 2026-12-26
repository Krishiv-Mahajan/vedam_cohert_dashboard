import type {
  CurriculumMissionItem,
  CurriculumSessionItem,
  WeekWorkloadBudget,
} from "../types/curriculum-editor";

/**
 * Workload Planning Budget constants:
 * - 390 minutes per full week (Days 1–175, Weeks 1–25)
 * - 360 minutes in the final five days (Days 176–180, Week 26)
 */
export const STANDARD_WEEK_BUDGET_MINUTES = 390;
export const FINAL_WEEK_BUDGET_MINUTES = 360;

/**
 * Resolves the 7-day cohort week number (1 to 26) for a given cohort day (1 to 180).
 */
export function getWeekNumberFromDay(dayNumber: number): number {
  if (dayNumber < 1) return 1;
  if (dayNumber > 180) return 26;
  return Math.ceil(dayNumber / 7);
}

/**
 * Returns the day range [startDay, endDay] for a given week number (1 to 26).
 */
export function getDayRangeForWeek(weekNumber: number): {
  startDay: number;
  endDay: number;
} {
  const safeWeek = Math.max(1, Math.min(26, weekNumber));
  const startDay = (safeWeek - 1) * 7 + 1;
  const endDay = safeWeek === 26 ? 180 : safeWeek * 7;
  return { startDay, endDay };
}

/**
 * Gets the maximum allowed workload minutes for a specific week number.
 */
export function getMaxBudgetForWeek(weekNumber: number): number {
  return weekNumber === 26
    ? FINAL_WEEK_BUDGET_MINUTES
    : STANDARD_WEEK_BUDGET_MINUTES;
}

/**
 * Computes weekly workload budget for a specified week and optional track filter.
 *
 * Invariants:
 * 1. Standard weeks (1–25) cap at 390 min; Week 26 (Days 176–180) caps at 360 min.
 * 2. Electives: An elective mission replaces standard work rather than stacking extra
 *    mandatory minutes if a required mission exists on the same day. However, for baseline
 *    curriculum authoring calculation, required missions + common workshops are tallied.
 * 3. Sessions and missions scheduled for that week are summed.
 */
export function calculateWeekWorkloadBudget(
  weekNumber: number,
  missions: CurriculumMissionItem[],
  sessions: CurriculumSessionItem[],
  selectedTrackId?: string | null,
): WeekWorkloadBudget {
  const { startDay, endDay } = getDayRangeForWeek(weekNumber);
  const maxBudgetMinutes = getMaxBudgetForWeek(weekNumber);

  // Filter missions falling into this week
  const weekMissions = missions.filter((m) => {
    if (m.day_number < startDay || m.day_number > endDay) return false;
    // Track scoping: null is Common Readiness (applies to all); otherwise must match selectedTrackId
    if (selectedTrackId) {
      return m.track_id === null || m.track_id === selectedTrackId;
    }
    return true;
  });

  // For budget calculation, elective missions do NOT stack extra mandatory minutes.
  // We sum required & catch_up missions; if only electives exist, take the max single elective.
  let missionMinutes = 0;
  const missionsByDay = new Map<number, CurriculumMissionItem[]>();

  for (const m of weekMissions) {
    const list = missionsByDay.get(m.day_number) ?? [];
    list.push(m);
    missionsByDay.set(m.day_number, list);
  }

  for (const [, dayMissions] of missionsByDay.entries()) {
    const requiredOnDay = dayMissions.filter((m) => m.kind !== "elective");
    if (requiredOnDay.length > 0) {
      for (const m of requiredOnDay) {
        const v = m.publishedVersion || m.activeVersion;
        missionMinutes += v?.estimated_minutes ?? 0;
      }
    } else {
      // If only electives on this day, count the maximum single elective workload
      let maxElective = 0;
      for (const m of dayMissions) {
        const v = m.publishedVersion || m.activeVersion;
        const mins = v?.estimated_minutes ?? 0;
        if (mins > maxElective) maxElective = mins;
      }
      missionMinutes += maxElective;
    }
  }

  // Filter sessions falling into this week
  const weekSessions = sessions.filter((s) => {
    if (s.day_number < startDay || s.day_number > endDay) return false;
    if (selectedTrackId) {
      return s.track_id === null || s.track_id === selectedTrackId;
    }
    return true;
  });

  const sessionMinutes = weekSessions.reduce(
    (sum, s) => sum + (s.expected_duration_minutes ?? 0),
    0,
  );

  const totalPlannedMinutes = missionMinutes + sessionMinutes;
  const isOverBudget = totalPlannedMinutes > maxBudgetMinutes;
  const remainingMinutes = maxBudgetMinutes - totalPlannedMinutes;

  let budgetStatus: "within_budget" | "at_capacity" | "over_budget" =
    "within_budget";
  if (totalPlannedMinutes > maxBudgetMinutes) {
    budgetStatus = "over_budget";
  } else if (totalPlannedMinutes === maxBudgetMinutes) {
    budgetStatus = "at_capacity";
  }

  return {
    weekNumber,
    startDay,
    endDay,
    maxBudgetMinutes,
    totalPlannedMinutes,
    missionMinutes,
    sessionMinutes,
    isOverBudget,
    budgetStatus,
    remainingMinutes,
  };
}

/**
 * Validates mission draft parameters before save or publish.
 */
export function validateMissionPublication(version: {
  title?: string | null;
  objective?: string | null;
  evidenceRequirements?: string | null;
  estimatedMinutes?: number | null;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!version.title || version.title.trim().length === 0) {
    errors.push("Mission title is required.");
  }
  if (!version.objective || version.objective.trim().length === 0) {
    errors.push("Learning objective is required for publication.");
  }
  if (
    !version.evidenceRequirements ||
    version.evidenceRequirements.trim().length === 0
  ) {
    errors.push(
      "Completion evidence requirements are required for publication.",
    );
  }
  if (
    version.estimatedMinutes === null ||
    version.estimatedMinutes === undefined ||
    version.estimatedMinutes <= 0
  ) {
    errors.push("Estimated workload minutes must be greater than 0.");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
