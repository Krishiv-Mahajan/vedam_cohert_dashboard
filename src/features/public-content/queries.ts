import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

function createPublicClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createAnonClient<Database>(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
import type {
  PublicTrackSummary,
  PublicPhaseSummary,
  PublicSessionSummary,
  ProgrammeOverviewData,
  ConsentedPortfolioItem,
  ConsentedRecognitionData,
  ConsentedLeaderboardEntry,
} from "./types";

/**
 * Default fallback tracks when DB has no custom records seeded yet.
 * Exactly matches 01 Cohort Model and Feature Book F01.
 */
const DEFAULT_TRACKS: PublicTrackSummary[] = [
  {
    id: "web_apps",
    code: "web_apps",
    name: "Web and Apps",
    summary:
      "Modern full-stack web applications, TypeScript architectures, robust API integrations, responsive interfaces, and scalable frontend state management.",
    sortOrder: 1,
  },
  {
    id: "python_ai",
    code: "python_ai",
    name: "Python and AI",
    summary:
      "Data pipelines, backend services, LLM application engineering, evaluation workflows, and production machine learning tooling.",
    sortOrder: 2,
  },
  {
    id: "systems_devops",
    code: "systems_devops",
    name: "Systems and DevOps",
    summary:
      "Linux internals, cloud infrastructure, container orchestration, CI/CD observability, and reliable operational tooling.",
    sortOrder: 3,
  },
  {
    id: "developer_tools",
    code: "developer_tools",
    name: "Developer Tools",
    summary:
      "CLI applications, developer productivity utilities, code analysis tools, test harnesses, and open source package ecosystems.",
    sortOrder: 4,
  },
];

const DEFAULT_PHASES: PublicPhaseSummary[] = [
  {
    id: "phase_1",
    sequence: 1,
    name: "Foundations & Readiness",
    summary:
      "Days 1–28: Common engineering baseline, diagnostic onboarding, version control discipline, testing fundamentals, and initial track exploration.",
    startDay: 1,
    endDay: 28,
  },
  {
    id: "phase_2",
    sequence: 2,
    name: "Primary Track Deep Dive",
    summary:
      "Days 29–90: Formal track placement, small group pods, weekly mentored missions, deliberate failure analysis, and core domain architecture.",
    startDay: 29,
    endDay: 90,
  },
  {
    id: "phase_3",
    sequence: 3,
    name: "Open Source Contributions",
    summary:
      "Days 91–150: Real-world open source repository engagement, issue discovery, peer-reviewed pull requests, independent verification, and quality rubric scoring.",
    startDay: 91,
    endDay: 150,
  },
  {
    id: "phase_4",
    sequence: 4,
    name: "Capstones & Graduation",
    summary:
      "Days 151–180: Production milestone delivery, technical defense, portfolio showcases, project handovers, and cohort graduation.",
    startDay: 151,
    endDay: 180,
  },
];

/**
 * Fetch public tracks from public.tracks table using anon RLS client.
 */
const fetchPublicTracksUncached = unstable_cache(
  async (): Promise<PublicTrackSummary[]> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("tracks")
      .select("id, code, name, summary, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    if (!data || data.length === 0) {
      return DEFAULT_TRACKS;
    }

    return data.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      summary: t.summary,
      sortOrder: t.sort_order,
    }));
  },
  ["public-tracks"],
  { revalidate: 60, tags: ["public-content"] },
);

export const getPublicTracks = cache(
  async (): Promise<PublicTrackSummary[]> => {
    try {
      return await fetchPublicTracksUncached();
    } catch {
      return DEFAULT_TRACKS;
    }
  },
);

/**
 * Fetch public programme overview data (P01).
 * Strictly complies with Zero Private Joins (IA03) and D03 Launch Date Gate.
 */
const fetchProgrammeOverviewUncached = unstable_cache(
  async (): Promise<ProgrammeOverviewData> => {
    const tracks = getPublicTracks();
    const supabase = createPublicClient();

    // Query published cohorts (status <> 'draft')
    const { data: cohortData, error: cohortError } = await supabase
      .from("cohorts")
      .select(
        "id, name, intake_number, planned_days, planned_sessions, eligible_academic_years, status",
      )
      .neq("status", "draft")
      .order("intake_number", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (cohortError) {
      throw new Error(cohortError.message);
    }

    if (!cohortData) {
      return {
        cohortName: "Vedam Cohort 01",
        intakeNumber: 1,
        plannedDays: 180,
        plannedSessions: 26,
        eligibleAcademicYears: [1, 2],
        hasApprovedCalendar: false,
        calendarStartDate: null,
        phases: DEFAULT_PHASES,
        tracks: await tracks,
      };
    }

    const [
      { data: calendarData, error: calendarError },
      { data: phasesData, error: phasesError },
    ] = await Promise.all([
      supabase
        .from("cohort_calendar_versions")
        .select("id, status, start_date")
        .eq("cohort_id", cohortData.id)
        .eq("status", "approved")
        .maybeSingle(),
      supabase
        .from("cohort_phases")
        .select("id, sequence, name, summary, start_day, end_day")
        .eq("cohort_id", cohortData.id)
        .order("sequence", { ascending: true }),
    ]);

    if (calendarError) {
      throw new Error(calendarError.message);
    }
    if (phasesError) {
      throw new Error(phasesError.message);
    }

    const phases: PublicPhaseSummary[] =
      phasesData && phasesData.length > 0
        ? phasesData.map((p) => ({
            id: p.id,
            sequence: p.sequence,
            name: p.name,
            summary: p.summary,
            startDay: p.start_day,
            endDay: p.end_day,
          }))
        : DEFAULT_PHASES;

    return {
      cohortName: cohortData.name,
      intakeNumber: cohortData.intake_number,
      plannedDays: cohortData.planned_days,
      plannedSessions: cohortData.planned_sessions,
      eligibleAcademicYears: cohortData.eligible_academic_years,
      hasApprovedCalendar: !!calendarData,
      calendarStartDate: calendarData?.start_date ?? null,
      phases,
      tracks: await tracks,
    };
  },
  ["public-programme-overview"],
  { revalidate: 60, tags: ["public-content"] },
);

export const getProgrammeOverview = cache(
  async (): Promise<ProgrammeOverviewData> => {
    try {
      return await fetchProgrammeOverviewUncached();
    } catch {
      return {
        cohortName: "Vedam Cohort 01",
        intakeNumber: 1,
        plannedDays: 180,
        plannedSessions: 26,
        eligibleAcademicYears: [1, 2],
        hasApprovedCalendar: false,
        calendarStartDate: null,
        phases: DEFAULT_PHASES,
        tracks: await getPublicTracks(),
      };
    }
  },
);

/**
 * Fetch published public events and sessions (P03).
 * Strict rules:
 * - audience = 'public'
 * - status != 'draft'
 * - Unconfirmed speakers marked 'proposed'
 * - Cancelled events shown with public Cancelled status badge without leaking internal notes
 * - Zero Private Joins (never joins logistics or attendance)
 */
const fetchPublicSessionsUncached = unstable_cache(
  async (limit?: number): Promise<PublicSessionSummary[]> => {
    const supabase = createPublicClient();

    // Public sessions query under anon RLS
    const query = supabase
      .from("sessions")
      .select(
        "id, code, sequence, day_number, title, objectives, audience, status, scheduled_start, scheduled_end, location_label, track_id",
      )
      .eq("audience", "public")
      .neq("status", "draft")
      .order("sequence", { ascending: true });

    const { data: sessions, error: sessionsError } = await (limit === undefined
      ? query
      : query.limit(limit));

    if (sessionsError) {
      throw new Error(sessionsError.message);
    }

    if (!sessions || sessions.length === 0) {
      return [];
    }

    const sessionIds = sessions.map((s) => s.id);

    const [{ data: speakersData }, { data: resourcesData }] = await Promise.all(
      [
        supabase
          .from("session_speakers")
          .select("id, session_id, display_name, kind, status, public_bio")
          .in("session_id", sessionIds),
        supabase
          .from("session_resources")
          .select(
            "id, session_id, title, url, is_recording, audience, published_at",
          )
          .in("session_id", sessionIds)
          .eq("audience", "public")
          .not("published_at", "is", null),
      ],
    );

    const speakersBySession = new Map<
      string,
      PublicSessionSummary["speakers"]
    >();
    speakersData?.forEach((sp) => {
      const list = speakersBySession.get(sp.session_id) ?? [];
      list.push({
        id: sp.id,
        displayName: sp.display_name,
        kind: sp.kind,
        status: sp.status,
        publicBio: sp.public_bio,
      });
      speakersBySession.set(sp.session_id, list);
    });

    const resourcesBySession = new Map<
      string,
      PublicSessionSummary["resources"]
    >();
    resourcesData?.forEach((res) => {
      const list = resourcesBySession.get(res.session_id) ?? [];
      list.push({
        id: res.id,
        title: res.title,
        url: res.url,
        isRecording: res.is_recording,
      });
      resourcesBySession.set(res.session_id, list);
    });

    // Map track names
    const tracks = await getPublicTracks();
    const trackMap = new Map(tracks.map((t) => [t.id, t.name]));

    return sessions.map((s) => ({
      id: s.id,
      code: s.code,
      sequence: s.sequence,
      dayNumber: s.day_number,
      title: s.title,
      objectives: s.objectives,
      status: s.status,
      scheduledStart: s.scheduled_start,
      scheduledEnd: s.scheduled_end,
      locationLabel: s.location_label,
      trackName: s.track_id ? (trackMap.get(s.track_id) ?? null) : null,
      speakers: speakersBySession.get(s.id) ?? [],
      resources: resourcesBySession.get(s.id) ?? [],
    }));
  },
  ["public-sessions"],
  { revalidate: 60, tags: ["public-content"] },
);

export const getPublicSessions = cache(
  async (limit?: number): Promise<PublicSessionSummary[]> => {
    try {
      return await fetchPublicSessionsUncached(limit);
    } catch {
      return [];
    }
  },
);

/**
 * Fetch consented portfolio items (P04 / M08).
 * Privacy & Security Invariants:
 * - Query executes via user/anon RLS client (never admin)
 * - RLS policy on portfolio_items: only items where private.is_item_published(id) is true
 * - RLS policy on portfolios: only portfolios where private.has_published_items(id) is true
 * - Never joins raw wallets, private scores, or unconsented profiles
 */
export const getConsentedShowcaseItems = cache(
  async (): Promise<ConsentedPortfolioItem[]> => {
    try {
      const supabase = createPublicClient();

      // Query published portfolio items visible through RLS
      const { data: items, error: itemsError } = await supabase
        .from("portfolio_items")
        .select(
          "id, portfolio_id, source_type, public_title, public_summary, sort_order",
        )
        .order("sort_order", { ascending: true })
        .limit(12);

      if (itemsError || !items || items.length === 0) {
        return [];
      }

      const portfolioIds = Array.from(
        new Set(items.map((i) => i.portfolio_id)),
      );

      // Fetch matching consented public portfolios
      const { data: portfolios } = await supabase
        .from("portfolios")
        .select("id, public_slug, public_display_name, headline")
        .in("id", portfolioIds);

      const portfolioMap = new Map(
        portfolios?.map((p) => [
          p.id,
          {
            slug: p.public_slug,
            name: p.public_display_name,
            headline: p.headline,
          },
        ]) ?? [],
      );

      return items.map((item) => {
        const author = portfolioMap.get(item.portfolio_id);
        return {
          id: item.id,
          portfolioId: item.portfolio_id,
          sourceType: item.source_type,
          publicTitle: item.public_title,
          publicSummary: item.public_summary,
          authorDisplayName: author?.name ?? "Anonymous Builder",
          authorHeadline: author?.headline ?? null,
          authorSlug: author?.slug ?? null,
        };
      });
    } catch {
      return [];
    }
  },
);

/**
 * Fetch consented recognition leaderboard for active public period (M08).
 * Calls public.recognition_leaderboard(period_id) RPC.
 * Identities appear only if public_identity_consent is true.
 */
export async function getConsentedRecognition(): Promise<ConsentedRecognitionData> {
  const [leaderboard, showcaseItems] = await Promise.all([
    getPublishedLeaderboard(),
    getConsentedShowcaseItems(),
  ]);
  return { ...leaderboard, showcaseItems };
}

const getPublishedLeaderboard = cache(
  async (): Promise<Omit<ConsentedRecognitionData, "showcaseItems">> => {
    try {
      const supabase = createPublicClient();

      // Fetch latest published recognition period for public audience
      const { data: periods, error: periodError } = await supabase
        .from("recognition_periods")
        .select("id, name, status, audience, starts_at, ends_at")
        .eq("status", "published")
        .eq("audience", "public")
        .order("ends_at", { ascending: false })
        .limit(1);

      if (periodError || !periods || periods.length === 0) {
        return {
          periodName: null,
          entries: [],
        };
      }

      const activePeriod = periods[0];

      // Call public RPC recognition_leaderboard
      const { data: leaderboardData, error: leaderboardError } =
        await supabase.rpc("recognition_leaderboard", {
          p_period_id: activePeriod.id,
        });

      if (leaderboardError || !leaderboardData) {
        return {
          periodName: activePeriod.name,
          entries: [],
        };
      }

      const entries: ConsentedLeaderboardEntry[] = leaderboardData.map(
        (row) => ({
          rank: Number(row.rank),
          displayName: row.display_name ?? "Anonymous Builder",
          xp: Number(row.xp),
        }),
      );

      return {
        periodName: activePeriod.name,
        entries,
      };
    } catch {
      return {
        periodName: null,
        entries: [],
      };
    }
  },
);

/**
 * Check whether application submissions are currently enabled (F03).
 * Uses the authenticated-only `get_application_submission_consent` RPC,
 * returning false for unauthenticated visitors and during the student pilot.
 */
export const isPublicApplicationSubmissionOpen = cache(
  async (): Promise<boolean> => {
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getClaims();
      if (!data?.claims?.sub) return false;

      const { data: consent, error } = await supabase
        .rpc("get_application_submission_consent")
        .maybeSingle();

      return !error && Boolean(consent);
    } catch {
      return false;
    }
  },
);

export const isPublicSessionSignedIn = cache(async (): Promise<boolean> => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    return Boolean(data?.claims?.sub);
  } catch {
    return false;
  }
});
