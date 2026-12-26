import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Globe, Lock, Users } from "lucide-react";
import { getPublishedContentBySlug } from "@/features/public-content/content-publishing-queries";

export const dynamic = "force-dynamic";

interface PublicContentPageProps {
  params: Promise<{
    slug: string[];
  }>;
}

export async function generateMetadata({
  params,
}: PublicContentPageProps): Promise<Metadata> {
  const { slug } = await params;
  const content = await getPublishedContentBySlug(slug.join("/"));

  if (!content) {
    return {
      title: "Page Not Found | Vedam School of Technology",
    };
  }

  const description = content.body
    ? content.body.replace(/\s+/g, " ").trim().slice(0, 160)
    : undefined;

  return {
    title: `${content.title} | Vedam School of Technology`,
    description,
  };
}

export default async function PublicContentPage({
  params,
}: PublicContentPageProps) {
  const { slug } = await params;
  const content = await getPublishedContentBySlug(slug.join("/"));

  if (!content) {
    notFound();
  }

  const publishedDate = content.publishedAt || content.firstPublishedAt;
  const kindLabel = content.kind.replace(/_/g, " ");

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Back to Home
      </Link>

      <article className="mt-6 space-y-6 rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-10">
        <header className="space-y-4 border-b border-border/70 pb-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 font-medium text-foreground/80 capitalize">
              {content.audience === "public" ? (
                <Globe className="size-3" />
              ) : content.audience === "cohort" ? (
                <Users className="size-3" />
              ) : (
                <Lock className="size-3" />
              )}
              {content.audience}
              {content.audience === "cohort" && content.cohortName
                ? ` · ${content.cohortName}`
                : ""}
            </span>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary capitalize">
              {kindLabel}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              v{content.versionNumber}.0
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {content.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="font-mono">/{content.slug}</span>
            {publishedDate && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-3.5" />
                Published{" "}
                {new Date(publishedDate).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            )}
          </div>
        </header>

        <div className="text-sm leading-7 whitespace-pre-wrap text-foreground/90 sm:text-base">
          {content.body || "No content available for this version."}
        </div>
      </article>
    </main>
  );
}
