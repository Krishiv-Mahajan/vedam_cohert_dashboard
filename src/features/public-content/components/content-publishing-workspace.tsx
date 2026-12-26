"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText,
  Globe,
  Users,
  Plus,
  Eye,
  XCircle,
  Archive,
  Search,
  AlertTriangle,
  Check,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  ContentItemDetails,
  ContentPublishingDashboardData,
  ContentKind,
  ContentAudience,
} from "../types/content-publishing";
import {
  draftContentAction,
  publishContentVersionAction,
  withdrawContentAction,
} from "../content-publishing-actions";

interface ContentPublishingWorkspaceProps {
  initialData: ContentPublishingDashboardData;
  userRoles?: string[];
}

type AudienceFilter = "all" | "public" | "cohort" | "internal";

export function ContentPublishingWorkspace({
  initialData,
  userRoles = [],
}: ContentPublishingWorkspaceProps) {
  const router = useRouter();
  const [data, setData] = useState<ContentPublishingDashboardData>(initialData);
  const [prevInitialData, setPrevInitialData] = useState(initialData);

  // Sync state if server re-renders initialData (React recommended pattern without useEffect)
  if (initialData !== prevInitialData) {
    setPrevInitialData(initialData);
    setData(initialData);
  }

  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    initialData.items[0]?.id ?? null,
  );

  // Modal states
  const [isDrafting, setIsDrafting] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Form states for Draft Modal
  const [formSlug, setFormSlug] = useState("");
  const [formKind, setFormKind] = useState<ContentKind>("page");
  const [formAudience, setFormAudience] = useState<ContentAudience>("public");
  const [formCohortId, setFormCohortId] = useState<string>("");
  const [formTitle, setFormTitle] = useState("");
  const [formBody, setFormBody] = useState("");
  const [formChangeSummary, setFormChangeSummary] = useState("");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Withdrawal form states
  const [withdrawReason, setWithdrawReason] = useState("");

  const selectedItem = data.items.find((i) => i.id === selectedItemId) || null;

  // Audience publishing permission check per private.can_publish_content
  const canPublishItem = (
    item: ContentItemDetails,
  ): { allowed: boolean; reason?: string } => {
    const isGlobalAdmin = userRoles.includes("platform_admin");
    const isCommunityPublisher =
      userRoles.includes("community_publisher") || isGlobalAdmin;
    const isGovernance = userRoles.includes("governance") || isGlobalAdmin;
    const isCurriculumLead =
      userRoles.includes("curriculum_lead") || isGlobalAdmin;

    if (item.audience === "public") {
      if (!isCommunityPublisher) {
        return {
          allowed: false,
          reason:
            "Publishing to 'Public' requires the Community Publisher role.",
        };
      }
    } else if (item.audience === "cohort") {
      if (!isCommunityPublisher && !isCurriculumLead) {
        return {
          allowed: false,
          reason:
            "Publishing to 'Cohort' requires Community Publisher or Curriculum Lead.",
        };
      }
    } else if (item.audience === "internal") {
      if (!isCommunityPublisher && !isGovernance) {
        return {
          allowed: false,
          reason:
            "Publishing to 'Internal' requires Community Publisher or Governance.",
        };
      }
    }
    return { allowed: true };
  };

  // Open Draft Modal (new item or new version)
  const handleOpenDraftModal = (item?: ContentItemDetails) => {
    setActionError(null);
    setActionSuccess(null);
    if (item) {
      setEditingItemId(item.id);
      setFormSlug(item.slug);
      setFormKind(item.kind);
      setFormAudience(item.audience);
      setFormCohortId(item.cohortId || data.cohorts[0]?.id || "");
      setFormTitle(item.currentVersion?.title || "");
      setFormBody(item.currentVersion?.body || "");
      setFormChangeSummary(
        `Revision of version ${item.currentVersion?.versionNumber || 1}`,
      );
    } else {
      setEditingItemId(null);
      setFormSlug("");
      setFormKind("announcement");
      setFormAudience("public");
      setFormCohortId(data.cohorts[0]?.id || "");
      setFormTitle("");
      setFormBody("");
      setFormChangeSummary("Initial publication draft");
    }
    setIsDrafting(true);
  };

  // Submit Draft
  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    startTransition(async () => {
      const res = await draftContentAction({
        itemId: editingItemId || undefined,
        slug: formSlug.trim() || undefined,
        kind: formKind,
        audience: formAudience,
        cohortId: formAudience === "cohort" ? formCohortId : null,
        title: formTitle.trim(),
        body: formBody.trim(),
        changeSummary: formChangeSummary.trim() || undefined,
      });

      if (!res.success) {
        setActionError(res.error || "Failed to save draft.");
      } else {
        setActionSuccess("Draft saved successfully with tracked versioning.");
        setIsDrafting(false);
        const savedItemId = res.data?.itemId;
        const savedVersionId = res.data?.versionId;

        // Optimistic refresh
        setData((prev) => {
          const itemExists = prev.items.some((i) => i.id === savedItemId);
          if (itemExists) {
            const nextItems = prev.items.map((i) => {
              if (i.id !== savedItemId) return i;
              const newVer = {
                id: savedVersionId || `v-${Date.now()}`,
                contentItemId: i.id,
                versionNumber: (i.currentVersion?.versionNumber ?? 0) + 1,
                status: "draft" as const,
                title: formTitle.trim(),
                body: formBody.trim(),
                attachmentPaths: [],
                changeSummary: formChangeSummary.trim() || null,
                draftedBy: "current-user",
                publishedBy: null,
                publishedAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };
              return {
                ...i,
                kind: formKind,
                audience: formAudience,
                cohortId: formAudience === "cohort" ? formCohortId : null,
                cohortName:
                  data.cohorts.find((c) => c.id === formCohortId)?.name ?? null,
                status: "draft" as const,
                currentVersion: newVer,
                versions: [newVer, ...i.versions],
              };
            });
            return { ...prev, items: nextItems };
          } else {
            // Brand new content item drafted
            const newVersion = {
              id: savedVersionId || `v-${Date.now()}`,
              contentItemId: savedItemId || `item-${Date.now()}`,
              versionNumber: 1,
              status: "draft" as const,
              title: formTitle.trim(),
              body: formBody.trim(),
              attachmentPaths: [],
              changeSummary: formChangeSummary.trim() || null,
              draftedBy: "current-user",
              publishedBy: null,
              publishedAt: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            const newItem: ContentItemDetails = {
              id: savedItemId || newVersion.contentItemId,
              slug:
                formSlug.trim() ||
                formTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
              kind: formKind,
              audience: formAudience,
              cohortId: formAudience === "cohort" ? formCohortId : null,
              cohortName:
                data.cohorts.find((c) => c.id === formCohortId)?.name ?? null,
              ownerId: "current-user",
              ownerName: "Content Publisher",
              status: "draft",
              firstPublishedAt: null,
              withdrawnAt: null,
              withdrawnReason: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              currentVersion: newVersion,
              versions: [newVersion],
            };
            return {
              ...prev,
              totalItems: prev.totalItems + 1,
              draftCount: prev.draftCount + 1,
              items: [newItem, ...prev.items],
            };
          }
        });

        if (savedItemId) {
          setSelectedItemId(savedItemId);
        }
        router.refresh();
      }
    });
  };

  // Submit Publish
  const handlePublishVersion = (versionId: string, itemId: string) => {
    setActionError(null);
    setActionSuccess(null);

    startTransition(async () => {
      const res = await publishContentVersionAction({ versionId, itemId });
      if (!res.success) {
        setActionError(res.error || "Failed to publish version.");
      } else {
        setActionSuccess(
          "Version successfully published! Public/cohort surfaces updated.",
        );
        setIsPreviewing(false);
        setData((prev) => ({
          ...prev,
          publishedCount: prev.publishedCount + 1,
          draftCount: Math.max(0, prev.draftCount - 1),
          items: prev.items.map((i) => {
            if (i.id !== itemId) return i;
            return {
              ...i,
              status: "published" as const,
              currentVersion: i.currentVersion
                ? {
                    ...i.currentVersion,
                    status: "published" as const,
                    publishedAt: new Date().toISOString(),
                  }
                : null,
            };
          }),
        }));
        router.refresh();
      }
    });
  };

  // Submit Withdraw
  const handleWithdrawItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !withdrawReason.trim()) return;
    setActionError(null);

    startTransition(async () => {
      const res = await withdrawContentAction({
        itemId: selectedItem.id,
        reason: withdrawReason.trim(),
      });

      if (!res.success) {
        setActionError(res.error || "Failed to withdraw content.");
      } else {
        setActionSuccess(
          "Content item successfully withdrawn with audit reason.",
        );
        setIsWithdrawing(false);
        setData((prev) => ({
          ...prev,
          publishedCount: Math.max(0, prev.publishedCount - 1),
          withdrawnCount: prev.withdrawnCount + 1,
          items: prev.items.map((i) => {
            if (i.id !== selectedItem.id) return i;
            return {
              ...i,
              status: "withdrawn" as const,
              withdrawnAt: new Date().toISOString(),
              withdrawnReason: withdrawReason.trim(),
            };
          }),
        }));
        router.refresh();
      }
    });
  };

  // Filter items
  const filteredItems = data.items.filter((item) => {
    if (audienceFilter !== "all" && item.audience !== audienceFilter)
      return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchSlug = item.slug.toLowerCase().includes(q);
      const matchTitle =
        item.currentVersion?.title.toLowerCase().includes(q) ?? false;
      if (!matchSlug && !matchTitle) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-semibold tracking-wider text-violet-600 uppercase">
            CONTENT GOVERNANCE
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Content Publishing &amp; Audience Boundary
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Maintain strict separation between public pages, enrolled-cohort
            resources, and internal records.
          </p>
        </div>

        <Button
          onClick={() => handleOpenDraftModal()}
          className="gap-1.5 self-start rounded-xl px-4 py-2.5 text-sm font-medium shadow-xs sm:self-auto"
        >
          <Plus className="size-4" />
          Draft New Content
        </Button>
      </div>

      {/* Global Alerts */}
      {actionSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <Check className="size-4 shrink-0 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {actionError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertTriangle className="size-4 shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}

      {/* KPI Counters (Uniform Clean White Surface) */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-slate-400" />
            <span className="text-xs font-medium text-slate-500">
              Total Content Items
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {data.totalItems}
          </p>
          <span className="text-[11px] text-slate-400">
            Across all audiences
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-medium text-slate-500">
              Published Live
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {data.publishedCount}
          </p>
          <span className="text-[11px] text-slate-400">
            Active public/cohort view
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-amber-500" />
            <span className="text-xs font-medium text-slate-500">
              Drafts / In Review
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {data.draftCount}
          </p>
          <span className="text-[11px] text-slate-400">
            Pending publication
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-rose-400" />
            <span className="text-xs font-medium text-slate-500">
              Withdrawn Items
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {data.withdrawnCount}
          </p>
          <span className="text-[11px] text-slate-400">
            Traceable tombstone
          </span>
        </div>
      </div>

      {/* 2-Column Split: Content Items List (Left) + Selected Item Detail / Versions (Right) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column (lg:col-span-5): Content Items List */}
        <div className="space-y-4 self-start lg:col-span-5">
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
            <div className="relative">
              <Search className="absolute top-2.5 left-3 size-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search title or slug..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-4 rounded-xl bg-slate-100/90 p-1 text-xs font-medium">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "public", label: "Public" },
                  { id: "cohort", label: "Cohort" },
                  { id: "internal", label: "Internal" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setAudienceFilter(tab.id)}
                  className={cn(
                    "rounded-lg py-1.5 text-center text-xs font-medium transition-all",
                    audienceFilter === tab.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-900",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[700px] space-y-2.5 overflow-y-auto pr-1">
            {filteredItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
                No content items matching your filter.
              </div>
            ) : (
              filteredItems.map((item) => {
                const isSelected = item.id === selectedItemId;
                const isPublished = item.status === "published";
                const isWithdrawn = item.status === "withdrawn";

                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelectedItemId(item.id);
                      setActionError(null);
                      setActionSuccess(null);
                    }}
                    className={cn(
                      "w-full space-y-2 rounded-xl p-3.5 text-left transition-all",
                      isSelected
                        ? "border border-l-4 border-violet-200/80 border-l-violet-600 bg-violet-50/60 shadow-2xs"
                        : "border border-slate-200/80 bg-white shadow-2xs hover:border-slate-300 hover:bg-slate-50/50",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                        <span className="font-mono font-bold text-slate-900">
                          /{item.slug}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize",
                            item.audience === "public"
                              ? "bg-emerald-50 text-emerald-700"
                              : item.audience === "cohort"
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-slate-100 text-slate-700",
                          )}
                        >
                          {item.audience}
                        </span>

                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize",
                            isPublished
                              ? "bg-emerald-100 text-emerald-700"
                              : isWithdrawn
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-700",
                          )}
                        >
                          {item.status}
                        </span>
                      </div>
                    </div>

                    <h4 className="line-clamp-1 text-xs font-semibold text-slate-900">
                      {item.currentVersion?.title || item.slug}
                    </h4>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="capitalize">
                        {item.kind.replace("_", " ")}
                      </span>
                      <span>v{item.currentVersion?.versionNumber || 1}.0</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column (lg:col-span-7): Selected Content Inspector, Preview, & Version History */}
        <div className="space-y-6 lg:col-span-7">
          {selectedItem ? (
            <div className="space-y-6">
              {/* Header Details Card */}
              <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-violet-700">
                      /{selectedItem.slug}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 capitalize">
                      {selectedItem.audience}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 capitalize">
                      {selectedItem.kind.replace("_", " ")}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedItem.status === "published" && (
                      <a
                        href={`/${selectedItem.slug.replace(/^\/+/, "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
                      >
                        <ExternalLink className="size-3.5" />
                        Open Live Page
                      </a>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1 rounded-xl text-xs"
                      onClick={() => setIsPreviewing(true)}
                    >
                      <Eye className="size-3.5" />
                      Live Preview
                    </Button>
                    <Button
                      size="sm"
                      className="gap-1 rounded-xl text-xs"
                      onClick={() => handleOpenDraftModal(selectedItem)}
                    >
                      Draft Revision
                    </Button>
                    {selectedItem.status === "published" && (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="gap-1 rounded-xl text-xs"
                        onClick={() => {
                          setWithdrawReason("");
                          setIsWithdrawing(true);
                        }}
                      >
                        <Archive className="size-3.5" />
                        Withdraw
                      </Button>
                    )}
                  </div>
                </div>

                <div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">
                    {selectedItem.currentVersion?.title || selectedItem.slug}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Author / Owner: {selectedItem.ownerName} · First Published:{" "}
                    {selectedItem.firstPublishedAt
                      ? new Date(
                          selectedItem.firstPublishedAt,
                        ).toLocaleDateString()
                      : "Not yet published"}
                  </p>
                </div>

                {/* Withdrawn Notice */}
                {selectedItem.status === "withdrawn" && (
                  <div className="space-y-1 rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-rose-950">
                      <XCircle className="size-4 text-rose-600" />
                      Withdrawn from Public Display
                    </span>
                    <p className="text-rose-800">
                      Reason:{" "}
                      {selectedItem.withdrawnReason ||
                        "Administrative withdrawal"}
                    </p>
                    <p className="text-[10px] text-rose-600">
                      Withdrawn on:{" "}
                      {new Date(selectedItem.withdrawnAt!).toLocaleString()}
                    </p>
                  </div>
                )}

                {/* Content Body Preview */}
                <div className="space-y-2 rounded-xl border border-slate-200/70 bg-slate-50/70 p-4">
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Active Body (Version{" "}
                    {selectedItem.currentVersion?.versionNumber || 1})
                  </span>
                  <div className="max-h-60 min-h-[110px] overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
                    {selectedItem.currentVersion?.body ||
                      "No body content drafted."}
                  </div>
                </div>
              </div>

              {/* Version History Table */}
              <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Traceable Revision History ({selectedItem.versions.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Immutable published versions
                  </span>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                      <tr>
                        <th className="px-3.5 py-2.5">Version</th>
                        <th className="px-3.5 py-2.5">Title</th>
                        <th className="px-3.5 py-2.5">Status</th>
                        <th className="px-3.5 py-2.5">Change Summary</th>
                        <th className="px-3.5 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedItem.versions.map((ver) => (
                        <tr key={ver.id} className="hover:bg-slate-50/50">
                          <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">
                            v{ver.versionNumber}.0
                          </td>
                          <td className="max-w-[160px] truncate px-3.5 py-2.5 font-medium text-slate-900">
                            {ver.title}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize",
                                ver.status === "published"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : ver.status === "superseded"
                                    ? "bg-slate-100 text-slate-500"
                                    : ver.status === "withdrawn"
                                      ? "bg-rose-100 text-rose-700"
                                      : "bg-amber-100 text-amber-700",
                              )}
                            >
                              {ver.status}
                            </span>
                          </td>
                          <td className="max-w-[180px] truncate px-3.5 py-2.5 text-slate-500">
                            {ver.changeSummary || "—"}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            {ver.status === "draft" ||
                            ver.status === "review" ? (
                              (() => {
                                const pubAuth = canPublishItem(selectedItem);
                                return (
                                  <div className="flex flex-col items-end gap-1">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className={cn(
                                        "h-7 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                                        pubAuth.allowed
                                          ? "border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                          : "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-60",
                                      )}
                                      onClick={() => {
                                        if (!pubAuth.allowed) {
                                          setActionError(
                                            pubAuth.reason ||
                                              "Not authorized to publish to this audience.",
                                          );
                                          return;
                                        }
                                        handlePublishVersion(
                                          ver.id,
                                          selectedItem.id,
                                        );
                                      }}
                                      disabled={isPending || !pubAuth.allowed}
                                      title={
                                        !pubAuth.allowed
                                          ? pubAuth.reason
                                          : undefined
                                      }
                                    >
                                      Publish
                                    </Button>
                                    {!pubAuth.allowed && (
                                      <span className="text-[10px] text-slate-400">
                                        Requires{" "}
                                        {selectedItem.audience === "public"
                                          ? "Community Publisher"
                                          : "Curriculum Lead / Publisher"}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()
                            ) : (
                              <span className="text-[10px] text-slate-400">
                                {ver.publishedAt
                                  ? new Date(
                                      ver.publishedAt,
                                    ).toLocaleDateString()
                                  : "Archived"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center text-xs text-slate-400">
              Select a content item from the list to view version history and
              publishing controls.
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: Draft Content / Revision */}
      {isDrafting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="text-base font-bold text-foreground">
                {editingItemId
                  ? `Draft Revision for /${formSlug}`
                  : "Draft New Content Item"}
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsDrafting(false)}
                disabled={isPending}
              >
                ✕
              </Button>
            </div>

            <form onSubmit={handleSaveDraft} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-foreground">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. spring-2026-admissions"
                    disabled={Boolean(editingItemId)}
                    value={formSlug}
                    onChange={(e) =>
                      setFormSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9/-]+/g, "-"),
                      )
                    }
                    className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-hidden disabled:opacity-60"
                  />
                  {!editingItemId && (
                    <span className="mt-1 block text-[10px] text-muted-foreground">
                      Minimum 2 characters, lowercase letters, digits, or
                      dashes.
                    </span>
                  )}
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-foreground">
                    Content Kind
                  </label>
                  <select
                    value={formKind}
                    onChange={(e) => setFormKind(e.target.value as ContentKind)}
                    className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-hidden"
                  >
                    <option value="announcement">Announcement</option>
                    <option value="page">Page</option>
                    <option value="policy_summary">Policy Summary</option>
                    <option value="programme_summary">Programme Summary</option>
                    <option value="resource">Resource</option>
                    <option value="showcase">Showcase</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-foreground">
                    Audience Scope
                  </label>
                  <select
                    value={formAudience}
                    onChange={(e) => {
                      const newAudience = e.target.value as ContentAudience;
                      setFormAudience(newAudience);
                      if (
                        newAudience === "cohort" &&
                        !formCohortId &&
                        data.cohorts.length > 0
                      ) {
                        setFormCohortId(data.cohorts[0].id);
                      }
                    }}
                    className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-hidden"
                  >
                    <option value="public">Public (Visible to everyone)</option>
                    <option value="cohort">
                      Cohort (Enrolled members only)
                    </option>
                    <option value="internal">
                      Internal (Staff &amp; Governance only)
                    </option>
                  </select>
                </div>

                {formAudience === "cohort" && (
                  <div>
                    <label className="mb-1 block font-semibold text-foreground">
                      Designated Cohort
                    </label>
                    <select
                      value={formCohortId}
                      onChange={(e) => setFormCohortId(e.target.value)}
                      className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-hidden"
                    >
                      {data.cohorts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} · {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block font-semibold text-foreground">
                  Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="Content title..."
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-foreground">
                  Body / Content
                </label>
                <textarea
                  rows={6}
                  required
                  placeholder="Markdown or text content..."
                  value={formBody}
                  onChange={(e) => setFormBody(e.target.value)}
                  className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-foreground">
                  Change Summary
                </label>
                <input
                  type="text"
                  placeholder="Summary of revisions for audit trail..."
                  value={formChangeSummary}
                  onChange={(e) => setFormChangeSummary(e.target.value)}
                  className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsDrafting(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Saving..." : "Save Draft Version"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Live Exact Preview */}
      {isPreviewing && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl space-y-6 overflow-y-auto rounded-2xl border border-border bg-card p-8 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <div className="flex items-center gap-2">
                <Eye className="size-4 text-primary" />
                <h3 className="text-base font-bold text-foreground">
                  Exact Preview · Audience: {selectedItem.audience}
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsPreviewing(false)}
              >
                ✕
              </Button>
            </div>

            <div className="space-y-4 rounded-xl border border-border bg-background p-6">
              <div className="flex items-center justify-between border-b border-border/40 pb-2 text-xs text-muted-foreground">
                {selectedItem.status === "published" ? (
                  <a
                    href={`/${selectedItem.slug.replace(/^\/+/, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                  >
                    /{selectedItem.slug}
                    <ExternalLink className="size-3" />
                  </a>
                ) : (
                  <span className="font-mono">/{selectedItem.slug}</span>
                )}
                <span className="capitalize">
                  {selectedItem.kind.replace("_", " ")}
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {selectedItem.currentVersion?.title}
              </h1>
              <div className="text-sm leading-relaxed whitespace-pre-wrap text-foreground/90">
                {selectedItem.currentVersion?.body}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-muted-foreground">
                Version {selectedItem.currentVersion?.versionNumber} · Status:{" "}
                {selectedItem.currentVersion?.status}
              </span>
              <div className="flex items-center gap-2">
                {selectedItem.status === "published" && (
                  <a
                    href={`/${selectedItem.slug.replace(/^\/+/, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
                  >
                    <ExternalLink className="size-3.5" />
                    Open Live Page
                  </a>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPreviewing(false)}
                >
                  Close Preview
                </Button>
                {selectedItem.currentVersion &&
                  selectedItem.currentVersion.status !== "published" &&
                  (() => {
                    const pubAuth = canPublishItem(selectedItem);
                    return (
                      <div className="flex flex-col items-end gap-1">
                        <Button
                          size="sm"
                          className={cn(
                            "text-white",
                            pubAuth.allowed
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "cursor-not-allowed bg-slate-300 opacity-60 hover:bg-slate-300",
                          )}
                          onClick={() => {
                            if (!pubAuth.allowed) {
                              setActionError(
                                pubAuth.reason ||
                                  "Not authorized to publish to this audience.",
                              );
                              return;
                            }
                            handlePublishVersion(
                              selectedItem.currentVersion!.id,
                              selectedItem.id,
                            );
                          }}
                          disabled={isPending || !pubAuth.allowed}
                          title={!pubAuth.allowed ? pubAuth.reason : undefined}
                        >
                          Confirm &amp; Publish
                        </Button>
                        {!pubAuth.allowed && (
                          <span className="text-[11px] font-medium text-amber-600">
                            {pubAuth.reason}
                          </span>
                        )}
                      </div>
                    );
                  })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Withdraw Content */}
      {isWithdrawing && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-destructive/30 bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="text-base font-bold text-destructive">
                Withdraw Content Item
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsWithdrawing(false)}
              >
                ✕
              </Button>
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              Withdrawn content is removed from public search and views. Old
              URLs resolve to a safe withdrawn state with the recorded audit
              reason.
            </p>

            <form onSubmit={handleWithdrawItem} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-foreground">
                  Withdrawal Reason (Required for Audit Trail)
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Superseded by new intake schedule / expired policy notice..."
                  value={withdrawReason}
                  onChange={(e) => setWithdrawReason(e.target.value)}
                  className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground focus:border-destructive focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsWithdrawing(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={isPending}
                >
                  {isPending ? "Withdrawing..." : "Confirm Withdrawal"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
