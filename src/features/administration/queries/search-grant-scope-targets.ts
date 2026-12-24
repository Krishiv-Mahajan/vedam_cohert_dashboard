"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import type { GrantScopeType } from "../types/roles";

export interface ScopeTargetOption {
  id: string;
  label: string;
}

/**
 * Lists selectable scope targets (cohorts, tracks, cohort_tracks, pods,
 * repositories, or projects) for the Request Role Grant dialog.
 */
export async function searchGrantScopeTargets(
  scopeType: GrantScopeType,
): Promise<ScopeTargetOption[]> {
  if (scopeType === "global") {
    return [];
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return [];
  }

  const authResult = await getUserAuthorization(supabase, user.id);
  const isAuthorizedAdmin = authResult.activeRoles.some(
    (r) => r.role === "governance" || r.role === "platform_admin",
  );
  if (!isAuthorizedAdmin) {
    return [];
  }

  switch (scopeType) {
    case "cohort": {
      const { data } = await supabase
        .from("cohorts")
        .select("id, code, name")
        .order("intake_number", { ascending: false })
        .limit(50);
      return (data ?? []).map((c) => ({
        id: c.id,
        label: `${c.code} — ${c.name}`,
      }));
    }
    case "track": {
      const { data } = await supabase
        .from("tracks")
        .select("id, code, name")
        .order("name", { ascending: true })
        .limit(50);
      return (data ?? []).map((t) => ({
        id: t.id,
        label: `${t.name} (${t.code})`,
      }));
    }
    case "cohort_track": {
      const { data } = await supabase
        .from("cohort_tracks")
        .select("id, cohort:cohorts(code), track:tracks(name)")
        .limit(50);
      return (data ?? []).map((ct) => {
        const cohortObj = Array.isArray(ct.cohort) ? ct.cohort[0] : ct.cohort;
        const trackObj = Array.isArray(ct.track) ? ct.track[0] : ct.track;
        return {
          id: ct.id,
          label: `${cohortObj?.code ?? "Cohort"} · ${trackObj?.name ?? "Track"}`,
        };
      });
    }
    case "pod": {
      const { data } = await supabase
        .from("pods")
        .select("id, name, cohort:cohorts(code)")
        .order("name", { ascending: true })
        .limit(50);
      return (data ?? []).map((p) => {
        const cohortObj = Array.isArray(p.cohort) ? p.cohort[0] : p.cohort;
        return {
          id: p.id,
          label: `${p.name}${cohortObj?.code ? ` (${cohortObj.code})` : ""}`,
        };
      });
    }
    case "repository": {
      const { data } = await supabase
        .from("repositories")
        .select("id, full_name")
        .order("full_name", { ascending: true })
        .limit(50);
      return (data ?? []).map((r) => ({
        id: r.id,
        label: r.full_name,
      }));
    }
    case "project": {
      const { data } = await supabase
        .from("projects")
        .select("id, name")
        .order("created_at", { ascending: false })
        .limit(50);
      return (data ?? []).map((p) => ({
        id: p.id,
        label: p.name,
      }));
    }
    default:
      return [];
  }
}
