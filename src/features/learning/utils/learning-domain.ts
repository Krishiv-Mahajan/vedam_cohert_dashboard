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
 * or `["2026-11-20","2026-11-25")` into clean start and end ISO date strings (YYYY-MM-DD).
 */
export function parseDateRange(rangeStr: unknown): {
  start: string | null;
  end: string | null;
  durationDays: number;
} {
  if (!rangeStr || typeof rangeStr !== "string") {
    return { start: null, end: null, durationDays: 0 };
  }

  const clean = rangeStr.replace(/["\s]/g, "");
  const match = clean.match(/^([[(])([^,]+),([^\])]+)([\])])$/);
  if (!match) {
    return { start: null, end: null, durationDays: 0 };
  }

  const [, startInclusive, rawStart, rawEnd, endInclusive] = match;
  let startMs = Date.parse(rawStart);
  let endMs = Date.parse(rawEnd);

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { start: null, end: null, durationDays: 0 };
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

  return {
    start: startDate,
    end: endDate,
    durationDays: diffDays,
  };
}

/**
 * Calculates the current cohort day number (1..180), respecting
 * start date, calendar pauses, and pre-launch status.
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
  elapsedCalendarDays: number;
} {
  const {
    startDate,
    nowMs = Date.now(),
    pauses = [],
    plannedDays = TOTAL_PLANNED_CURRICULUM_DAYS,
  } = params;

  if (!startDate) {
    return {
      dayNumber: 1,
      isPreLaunch: false,
      isCompleted: false,
      isPaused: false,
      activePause: null,
      elapsedCalendarDays: 1,
    };
  }

  const startMs = Date.parse(startDate);
  if (Number.isNaN(startMs)) {
    return {
      dayNumber: 1,
      isPreLaunch: false,
      isCompleted: false,
      isPaused: false,
      activePause: null,
      elapsedCalendarDays: 1,
    };
  }

  // If now is before cohort launch date
  if (nowMs < startMs) {
    return {
      dayNumber: 0,
      isPreLaunch: true,
      isCompleted: false,
      isPaused: false,
      activePause: null,
      elapsedCalendarDays: 0,
    };
  }

  // Check for an active calendar pause
  let activePause: CalendarPauseInfo | null = null;
  let pausedDaysPriorToNow = 0;

  for (const pause of pauses) {
    const pauseStartMs = Date.parse(pause.startDate);
    const pauseEndMs = Date.parse(pause.endDate);

    if (Number.isNaN(pauseStartMs) || Number.isNaN(pauseEndMs)) {
      continue;
    }

    if (nowMs >= pauseStartMs && nowMs < pauseEndMs) {
      activePause = pause;
    } else if (nowMs >= pauseEndMs) {
      // Pause already concluded prior to today
      pausedDaysPriorToNow += pause.durationDays;
    }
  }

  // Calculate gross calendar days since start (Day 1 on start date)
  const grossDiffDays = Math.floor((nowMs - startMs) / (1000 * 60 * 60 * 24));

  let netDay = grossDiffDays - pausedDaysPriorToNow + 1;

  if (activePause) {
    // During an active pause, progress is frozen at the day before the pause started
    const pauseStartGross = Math.floor(
      (Date.parse(activePause.startDate) - startMs) / (1000 * 60 * 60 * 24),
    );
    netDay = Math.max(1, pauseStartGross - pausedDaysPriorToNow + 1);
  }

  const clampedDay = Math.max(1, Math.min(plannedDays, netDay));
  const isCompleted = netDay > plannedDays;

  return {
    dayNumber: clampedDay,
    isPreLaunch: false,
    isCompleted,
    isPaused: activePause !== null,
    activePause,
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
