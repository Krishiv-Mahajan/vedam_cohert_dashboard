/**
 * F05 Pure Learning Domain Logic & Calculations
 *
 * Implements authoritative roadmap progression, calendar pause math,
 * phase state derivation, and catch-up detection without external side-effects.
 */

import {
  TOTAL_PLANNED_CURRICULUM_DAYS,
  type CalendarPauseInfo,
  type CatchUpOptions,
  type DailyFocusMission,
  type LearningSessionItem,
} from "../types/roadmap";

export const CANONICAL_CURRICULUM_PHASES: Array<{
  sequence: number;
  name: string;
  summary: string;
  startDay: number;
  endDay: number;
}> = [
  {
    sequence: 1,
    name: "Phase 1: Orientation, Readiness & Foundations",
    summary:
      "Diagnostic readiness, general software fundamentals, git setup, and track trials (Days 1–28). Track placement formalised Day 28.",
    startDay: 1,
    endDay: 28,
  },
  {
    sequence: 2,
    name: "Phase 2: Core Track Foundations & Applied Systems",
    summary:
      "Deep dive into primary track architecture, core assignments, daily missions, and live workshop sessions (Days 29–90).",
    startDay: 29,
    endDay: 90,
  },
  {
    sequence: 3,
    name: "Phase 3: Specialisation, Open Source & Team Builds",
    summary:
      "Curated issue bank participation, verified repository contributions, team sprints, and mentor code reviews (Days 91–150).",
    startDay: 91,
    endDay: 150,
  },
  {
    sequence: 4,
    name: "Phase 4: Capstones, Portfolio & Programme Wrap-up",
    summary:
      "Capstone delivery, mentor evaluation, item-level portfolio consent, alumni transition, and programme graduation (Days 151–180).",
    startDay: 151,
    endDay: 180,
  },
];

/**
 * Parses a PostgreSQL daterange string like `[2026-11-20,2026-11-25)`
 * or `["2026-11-20","2026-11-25")` into clean start, exclusive end,
 * inclusive end, and curriculum resume ISO date strings (YYYY-MM-DD).
 */
export function parseDateRange(rangeStr: unknown): {
  start: string | null;
  end: string | null; // Exclusive end date in Postgres canonical range
  inclusiveEnd: string | null; // Inclusive final calendar day paused
  resumesDate: string | null; // Date curriculum instruction resumes
  durationDays: number;
} {
  if (!rangeStr || typeof rangeStr !== "string") {
    return {
      start: null,
      end: null,
      inclusiveEnd: null,
      resumesDate: null,
      durationDays: 0,
    };
  }

  const clean = rangeStr.replace(/["\s]/g, "");
  const match = clean.match(/^([[(])([^,]+),([^\])]+)([\])])$/);
  if (!match) {
    return {
      start: null,
      end: null,
      inclusiveEnd: null,
      resumesDate: null,
      durationDays: 0,
    };
  }

  const [, startInclusive, rawStart, rawEnd, endInclusive] = match;
  let startMs = Date.parse(rawStart);
  let endMs = Date.parse(rawEnd);

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return {
      start: null,
      end: null,
      inclusiveEnd: null,
      resumesDate: null,
      durationDays: 0,
    };
  }

  // If start was '(' exclusive, advance 1 day
  if (startInclusive === "(") {
    startMs += 86400000;
  }
  // If end was ']' inclusive, add 1 day so [start, end) math is standard
  if (endInclusive === "]") {
    endMs += 86400000;
  }

  const startDate = new Date(startMs).toISOString().split("T")[0] ?? "";
  const endDate = new Date(endMs).toISOString().split("T")[0] ?? "";
  const diffDays = Math.max(
    0,
    Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)),
  );

  // Inclusive final paused calendar day is 1 day before the exclusive resume date
  const inclusiveEndMs = Math.max(startMs, endMs - 86400000);
  const inclusiveEndDate =
    new Date(inclusiveEndMs).toISOString().split("T")[0] ?? startDate;

  return {
    start: startDate,
    end: endDate,
    inclusiveEnd: inclusiveEndDate,
    resumesDate: endDate,
    durationDays: diffDays,
  };
}

/**
 * Resolves a timestamp in milliseconds into a YYYY-MM-DD calendar date string
 * in the specified IANA timezone (e.g. "Asia/Kolkata", "America/New_York", "UTC").
 * Falls back safely to UTC if timezone is invalid or unrecognized.
 */
export function getCalendarDateInTimezone(
  ms: number,
  timezone: string = "UTC",
): {
  dateStr: string;
  year: number;
  month: number;
  day: number;
} {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const dateStr = formatter.format(new Date(ms));
    const [y, m, d] = dateStr.split("-").map(Number);
    return {
      dateStr,
      year: y ?? 1970,
      month: m ?? 1,
      day: d ?? 1,
    };
  } catch {
    const date = new Date(ms);
    const dateStr = date.toISOString().split("T")[0] ?? "1970-01-01";
    const [y, m, d] = dateStr.split("-").map(Number);
    return {
      dateStr,
      year: y ?? 1970,
      month: m ?? 1,
      day: d ?? 1,
    };
  }
}

/**
 * Computes integer difference in calendar days between two YYYY-MM-DD dates (targetDate - startDate).
 * Uses UTC midnight comparison so day counts are immune to DST shifts and millisecond drift.
 */
export function diffCalendarDays(
  startDateStr: string,
  targetDateStr: string,
): number {
  const [sy, sm, sd] = startDateStr.split("-").map(Number);
  const [ty, tm, td] = targetDateStr.split("-").map(Number);
  if (!sy || !sm || !sd || !ty || !tm || !td) return 0;

  const startUtc = Date.UTC(sy, sm - 1, sd);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUtc - startUtc) / 86400000);
}

export interface CohortMembershipRecord {
  id: string;
  cohort_id: string;
  status: string;
  academic_year: number;
  joined_at: string;
  cohorts: {
    id: string;
    code: string;
    name: string;
    planned_days: number | null;
    planned_sessions: number | null;
    status: string;
  } | null;
}

/**
 * Deterministically resolves a single authoritative cohort membership for a student.
 *
 * Rules:
 * 1. Filter candidates to valid statuses: 'active' or 'paused'.
 * 2. Status Priority: 'active' takes precedence over 'paused'.
 * 3. Timestamp Ordering: If multiple memberships share the same status priority,
 *    select the one with the latest `joined_at` timestamp.
 * 4. Stable Tie-breaking: If `joined_at` is identical, tie-break deterministically
 *    by `id` descending.
 */
export function resolveActiveCohortMembership<T extends CohortMembershipRecord>(
  memberships: T[] | null | undefined,
): T | null {
  if (!memberships || memberships.length === 0) {
    return null;
  }

  const valid = memberships.filter(
    (m) => m.status === "active" || m.status === "paused",
  );

  if (valid.length === 0) {
    return null;
  }

  return (
    valid.slice().sort((a, b) => {
      const rankA = a.status === "active" ? 1 : 2;
      const rankB = b.status === "active" ? 1 : 2;
      if (rankA !== rankB) {
        return rankA - rankB;
      }

      const timeA = Date.parse(a.joined_at) || 0;
      const timeB = Date.parse(b.joined_at) || 0;
      if (timeA !== timeB) {
        return timeB - timeA;
      }

      return b.id.localeCompare(a.id);
    })[0] ?? null
  );
}

/**
 * Calculates the current cohort day number (1..180), respecting
 * start date, calendar pauses, pre-launch status, and cohort timezone.
 */
export function calculateCurrentCohortDay(params: {
  startDate: string | null;
  timezone?: string;
  nowMs?: number;
  pauses?: CalendarPauseInfo[];
  plannedDays?: number;
}): {
  dayNumber: number;
  isPreLaunch: boolean;
  isCompleted: boolean;
  isPaused: boolean;
  activePause: CalendarPauseInfo | null;
  frozenDayNumber?: number;
  resumeDayNumber?: number;
  elapsedCalendarDays: number;
} {
  const {
    startDate,
    timezone = "UTC",
    nowMs = Date.now(),
    pauses = [],
    plannedDays = TOTAL_PLANNED_CURRICULUM_DAYS,
  } = params;

  // If no start date is defined, the cohort calendar has not been approved
  // and has not launched yet. Return pre-launch Day 0.
  if (!startDate) {
    return {
      dayNumber: 0,
      isPreLaunch: true,
      isCompleted: false,
      isPaused: false,
      activePause: null,
      elapsedCalendarDays: 0,
    };
  }

  const cleanStart = startDate.split("T")[0] ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanStart)) {
    return {
      dayNumber: 0,
      isPreLaunch: true,
      isCompleted: false,
      isPaused: false,
      activePause: null,
      elapsedCalendarDays: 0,
    };
  }

  // Resolve current calendar date in the cohort's official timezone
  const currentCal = getCalendarDateInTimezone(nowMs, timezone);
  const currentDateStr = currentCal.dateStr;

  // Calculate gross calendar days since launch in the cohort timezone
  const grossDiffDays = diffCalendarDays(cleanStart, currentDateStr);

  // If current date in timezone is before start date -> Pre-launch orientation
  if (grossDiffDays < 0) {
    return {
      dayNumber: 0,
      isPreLaunch: true,
      isCompleted: false,
      isPaused: false,
      activePause: null,
      elapsedCalendarDays: 0,
    };
  }

  // Check for active or past calendar pauses based on calendar date comparison
  let activePause: CalendarPauseInfo | null = null;
  let pausedDaysPriorToNow = 0;

  for (const pause of pauses) {
    // A pause is active when currentDateStr is >= pause.startDate and < pause.endDate (exclusive upper bound)
    if (currentDateStr >= pause.startDate && currentDateStr < pause.endDate) {
      activePause = pause;
    } else if (currentDateStr >= pause.endDate) {
      // Pause already concluded prior to today
      pausedDaysPriorToNow += pause.durationDays;
    }
  }

  // If an active pause is in effect, curriculum progression is frozen.
  // The displayed day represents the last completed active learning day before the pause began.
  // When the pause lifts, the curriculum resumes on (frozenDayNumber + 1).
  if (activePause) {
    const pauseStartGross = diffCalendarDays(cleanStart, activePause.startDate);
    const frozenDayNumber = Math.max(1, pauseStartGross - pausedDaysPriorToNow);
    const resumeDayNumber = frozenDayNumber + 1;

    return {
      dayNumber: frozenDayNumber,
      isPreLaunch: false,
      isCompleted: false,
      isPaused: true,
      activePause,
      frozenDayNumber,
      resumeDayNumber,
      elapsedCalendarDays: grossDiffDays + 1,
    };
  }

  // Active curriculum day: gross days elapsed minus all concluded paused days + 1 (Day 1 on launch date)
  const netDay = grossDiffDays - pausedDaysPriorToNow + 1;
  const clampedDay = Math.max(1, Math.min(plannedDays, netDay));
  const isCompleted = netDay > plannedDays;

  return {
    dayNumber: clampedDay,
    isPreLaunch: false,
    isCompleted,
    isPaused: false,
    activePause: null,
    elapsedCalendarDays: grossDiffDays + 1,
  };
}

/**
 * Derives the active, completed, or upcoming status and progress of a curriculum phase.
 */
export function derivePhaseProgress(
  phase: { sequence: number; startDay: number; endDay: number },
  currentDay: number,
): {
  isCurrent: boolean;
  isCompleted: boolean;
  isUpcoming: boolean;
  progressPercent: number;
} {
  const totalDays = Math.max(1, phase.endDay - phase.startDay + 1);

  if (currentDay < phase.startDay) {
    return {
      isCurrent: false,
      isCompleted: false,
      isUpcoming: true,
      progressPercent: 0,
    };
  }

  if (currentDay > phase.endDay) {
    return {
      isCurrent: false,
      isCompleted: true,
      isUpcoming: false,
      progressPercent: 100,
    };
  }

  // Inside current phase
  const daysCompleted = currentDay - phase.startDay + 1;
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((daysCompleted / totalDays) * 100)),
  );

  return {
    isCurrent: true,
    isCompleted: false,
    isUpcoming: false,
    progressPercent,
  };
}

/**
 * Computes overall 180-day curriculum progress percentage (0..100).
 */
export function calculateCurriculumProgress(
  currentDay: number,
  totalDays: number = TOTAL_PLANNED_CURRICULUM_DAYS,
): number {
  if (currentDay <= 0) return 0;
  if (currentDay >= totalDays) return 100;
  return Math.round((currentDay / totalDays) * 1000) / 10;
}

/**
 * Determines catch-up options:
 * - Past delivered sessions that have an async recording link
 * - Unaccepted missions from past days
 */
export function deriveCatchUpOptions(
  sessions: LearningSessionItem[],
  missions: DailyFocusMission[],
  currentDay: number,
): CatchUpOptions {
  const missedSessionsWithAsync = sessions.filter(
    (s) =>
      s.dayNumber < currentDay &&
      (s.status === "delivered" || s.isDelivered) &&
      Boolean(s.asyncAlternativeUrl),
  );

  const pendingPastMissions = missions.filter(
    (m) =>
      m.dayNumber < currentDay &&
      m.kind === "required" &&
      m.submissionStatus !== "accepted",
  );

  const totalCount =
    missedSessionsWithAsync.length + pendingPastMissions.length;

  return {
    hasCatchUpNeeded: totalCount > 0,
    missedSessionsWithAsync,
    pendingPastMissions,
    totalCatchUpItemsCount: totalCount,
  };
}

/**
 * Formats day display string cleanly.
 */
export function formatDayDisplay(dayNumber: number): string {
  if (dayNumber <= 0) return "Pre-Launch Orientation";
  if (dayNumber > TOTAL_PLANNED_CURRICULUM_DAYS) return "Curriculum Complete";
  return `Day ${dayNumber} of ${TOTAL_PLANNED_CURRICULUM_DAYS}`;
}

/**
 * Formats date to clear, unambiguous string: e.g. "23 Nov 2026".
 */
export function formatDateClean(isoDate: string | null | undefined): string {
  if (!isoDate) return "TBD";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "TBD";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Formats session scheduled time range cleanly.
 */
export function formatSessionTimeWindow(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
): string {
  if (!startIso) return "Schedule Pending";
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return "Schedule Pending";

  const dateStr = formatDateClean(startIso);
  const startTime = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(start);

  if (!endIso) return `${dateStr} · ${startTime} UTC`;
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return `${dateStr} · ${startTime} UTC`;

  const endTime = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(end);

  return `${dateStr} · ${startTime} – ${endTime} UTC`;
}
