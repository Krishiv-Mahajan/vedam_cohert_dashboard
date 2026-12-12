import "server-only";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { createClient } from "@/lib/supabase/server";
import { catalogueCursor } from "../types/catalogue";
import { cataloguePage } from "../utils/catalogue";
import {
  procurementBudgetQuery,
  procurementHref,
  procurementPageQuery,
} from "./navigation";
import { ProposalForm } from "./form";
import { procurementScope } from "./access";

const pageSize = 25;
const budgetFields =
  "id,created_at,cohort_id,category,description,currency,proposed_amount,status,approval_request_id,proposal_revision,created_by";
function pagePosition(before?: string) {
  if (!before) return null;
  const cursor = catalogueCursor(before);
  if (!cursor.success) notFound();
  return cursor.data;
}

async function financeContext(path: string) {
  const db = await createClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user)
    redirect(`/login?${new URLSearchParams({ returnTo: path })}`);

  const scope = procurementScope(await getUserAuthorization(db, user.id));
  if (!scope) redirect("/access-denied");

  // A user can also hold an event-operations grant. Keep its wider session
  // budget visibility out of this workspace by limiting reads to finance scope.
  const budgetQuery = db.from("budget_lines").select(budgetFields);
  return {
    db,
    user,
    scope,
    budgets:
      scope.kind === "cohort"
        ? budgetQuery.in("cohort_id", scope.cohortIds)
        : budgetQuery,
  };
}

function amount(value: number, currency: string) {
  return `${currency} ${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

function NextPage({ href }: { href: string | null }) {
  return href ? (
    <Link className="underline" href={href}>
      Next page
    </Link>
  ) : null;
}

export async function ProcurementWorkspace({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = procurementPageQuery.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const { before } = parsed.data;
  const position = pagePosition(before);
  const { budgets, db, scope } = await financeContext(
    procurementHref(undefined, parsed.data),
  );
  let cohortQuery = db
    .from("cohorts")
    .select("id,name")
    .order("name")
    .limit(250);
  if (scope.kind === "cohort")
    cohortQuery = cohortQuery.in("id", scope.cohortIds);
  let query = budgets
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize + 1);
  if (position) {
    query = query.or(
      `created_at.lt.${position.at},and(created_at.eq.${position.at},id.lt.${position.id})`,
    );
  }
  const [result, cohorts] = await Promise.all([query, cohortQuery]);
  const page = cataloguePage(result.data ?? [], pageSize);
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Budgets and quotes</h1>
      {result.error ? (
        <p role="alert">Budgets could not be loaded. Try refreshing.</p>
      ) : page.items.length === 0 ? (
        <p>No budgets on this page.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {page.items.map((budget) => (
            <li key={budget.id} className="space-y-1 p-4">
              <Link
                className="font-medium break-words underline"
                href={procurementHref(budget.id, { budgetsBefore: before })}
              >
                {budget.description}
              </Link>
              <p className="text-sm text-muted-foreground capitalize">
                {budget.category} · Proposed{" "}
                {amount(budget.proposed_amount, budget.currency)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {cohorts.error ? (
        <p role="alert">Budget scopes could not be loaded.</p>
      ) : (
        <ProposalForm
          id=""
          revision={0}
          cohorts={cohorts.data ?? []}
          programmeWide={scope.kind === "global"}
          budgetsBefore={before}
        />
      )}
      <NextPage
        href={
          page.nextCursor
            ? procurementHref(undefined, { before: page.nextCursor })
            : null
        }
      />
    </main>
  );
}

export async function ProcurementBudget({
  params,
  searchParams,
}: {
  params: Promise<{ budgetId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const id = z.uuid().safeParse((await params).budgetId);
  if (!id.success) notFound();
  const parsed = procurementBudgetQuery.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const { before, budgetsBefore, quote: selectedQuote } = parsed.data;
  const position = pagePosition(before);
  const path = procurementHref(id.data, parsed.data);
  const { db, budgets, user } = await financeContext(path);
  const budget = await budgets.eq("id", id.data).maybeSingle();
  if (budget.error)
    return (
      <p role="alert" className="p-6">
        Budget could not be loaded. Try refreshing.
      </p>
    );
  if (!budget.data) notFound();

  let query = db
    .from("quotes")
    .select(
      "id,created_at,vendor,total_amount,currency,line_items,status,proposal_revision,approval_request_id,submitted_by",
    )
    .eq("budget_line_id", budget.data.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize + 1);
  if (selectedQuote) {
    query = query.eq("id", selectedQuote);
  } else if (position) {
    query = query.or(
      `created_at.lt.${position.at},and(created_at.eq.${position.at},id.lt.${position.id})`,
    );
  }
  const result = await query;
  const page = cataloguePage(result.data ?? [], pageSize);
  const source = budget.data;
  const basis = {
    currency: source.currency,
    amount: source.proposed_amount.toFixed(2),
    revision: source.proposal_revision,
  };
  const requestIds = [
    source.approval_request_id,
    ...page.items.map((quote) => quote.approval_request_id),
  ].filter((id): id is string => id !== null);
  const [requests, currentReviews] = requestIds.length
    ? await Promise.all([
        db
          .from("approval_requests")
          .select("id,status,kind,subject_table,subject_id")
          .in("id", requestIds),
        db.rpc("get_procurement_current_reviews", {
          p_budget: source.id,
          p_requests: requestIds,
        }),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  const current = new Set<string>(currentReviews.data ?? []);
  function needsReview(review: { id: string; status: string } | undefined) {
    return Boolean(
      review &&
      !currentReviews.error &&
      !current.has(review.id) &&
      ["submitted", "approved", "declined", "withdrawn"].includes(
        review.status,
      ),
    );
  }
  function requestFor(
    id: string | null,
    kind: "budget" | "quote",
    subject: string,
  ) {
    return requests.data?.find(
      (row) =>
        row.id === id &&
        row.kind === kind &&
        row.subject_id === subject &&
        row.subject_table === (kind === "budget" ? "budget_lines" : "quotes"),
    );
  }
  const budgetReview = requestFor(
    source.approval_request_id,
    "budget",
    source.id,
  );
  const budgetRevision = source.proposal_revision;
  const renewBudget = needsReview(budgetReview);
  const canEditBudget =
    budgetRevision &&
    source.status === "proposed" &&
    source.created_by === user.id &&
    (!source.approval_request_id ||
      budgetReview?.status === "changes_requested" ||
      renewBudget);

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <Link
        className="underline"
        href={procurementHref(undefined, { before: budgetsBefore })}
      >
        All budgets
      </Link>
      <h1 className="text-2xl font-semibold break-words">
        {budget.data.description}
      </h1>
      <p>
        Proposed budget{" "}
        {amount(budget.data.proposed_amount, budget.data.currency)}
      </p>
      {(requests.error || currentReviews.error) && (
        <p role="alert">Review status could not be loaded.</p>
      )}
      {renewBudget && (
        <p>The budget needs fresh review before approval can be recorded.</p>
      )}
      {selectedQuote && (
        <Link
          className="underline"
          href={procurementHref(source.id, { budgetsBefore })}
        >
          All quotes
        </Link>
      )}
      <ReviewStatus
        reference={source.approval_request_id}
        review={budgetReview}
        applied={source.status === "approved" && Boolean(budgetRevision)}
      />
      {canEditBudget ? (
        <ProposalForm
          key={`budget-${budgetRevision}-${budgetReview?.status}`}
          id={source.id}
          revision={budgetRevision}
          revising={budgetReview?.status === "changes_requested" || renewBudget}
          budget={{
            description: source.description,
            category: source.category,
            currency: source.currency,
            amount: source.proposed_amount.toFixed(2),
            cohortId: source.cohort_id,
          }}
        />
      ) : null}
      {budgetRevision &&
      source.status === "proposed" &&
      budgetReview?.status === "approved" &&
      current.has(budgetReview.id) ? (
        <ProposalForm
          key={`apply-budget-${budgetRevision}`}
          id={source.id}
          revision={budgetRevision}
          apply
        />
      ) : null}
      <h2 className="text-xl font-semibold">Quotes</h2>
      {result.error ? (
        <p role="alert">Quotes could not be loaded. Try refreshing.</p>
      ) : page.items.length === 0 ? (
        <p>No quotes on this page.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {page.items.map((quote) => {
            const review = requestFor(
              quote.approval_request_id,
              "quote",
              quote.id,
            );
            const revision = quote.proposal_revision;
            const renew = needsReview(review);
            const lines = lineItems.safeParse(quote.line_items);
            const editable =
              revision &&
              source.status !== "closed" &&
              quote.submitted_by === user.id &&
              (quote.status !== "approved" || renew) &&
              (!quote.approval_request_id ||
                review?.status === "changes_requested" ||
                renew);
            return (
              <li key={quote.id} className="space-y-2 p-4">
                <p className="font-medium break-words">{quote.vendor}</p>
                <p>Quoted total {amount(quote.total_amount, quote.currency)}</p>
                {quote.currency === source.currency &&
                  quote.total_amount > source.proposed_amount && (
                    <p>Above proposed budget</p>
                  )}
                {lines.success && (
                  <ul className="list-disc pl-5 text-sm">
                    {lines.data.map((line, index) => (
                      <li key={index} className="break-words">
                        {line.description} · {line.quantity} × {quote.currency}{" "}
                        {line.unitPrice}
                      </li>
                    ))}
                  </ul>
                )}
                <ReviewStatus
                  reference={quote.approval_request_id}
                  review={review}
                  applied={
                    quote.status === "approved" && Boolean(revision) && !renew
                  }
                />
                {renew && (
                  <p>
                    The parent terms or approval snapshot changed. This quote
                    needs fresh review.
                  </p>
                )}
                {editable && lines.success ? (
                  <ProposalForm
                    key={`quote-${revision}-${review?.status}`}
                    id={quote.id}
                    revision={revision}
                    parent={source.id}
                    basis={basis}
                    vendor={quote.vendor}
                    items={lines.data}
                    revising={review?.status === "changes_requested" || renew}
                  />
                ) : null}
                {revision &&
                source.status !== "closed" &&
                quote.status === "submitted" &&
                review?.status === "approved" &&
                current.has(review.id) ? (
                  <ProposalForm
                    key={`apply-quote-${revision}`}
                    id={quote.id}
                    revision={revision}
                    parent={source.id}
                    apply
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {source.status !== "closed" && (
        <ProposalForm
          key={`new-quote-${page.items[0]?.id}`}
          id=""
          revision={0}
          parent={source.id}
          basis={basis}
        />
      )}
      <NextPage
        href={
          page.nextCursor
            ? procurementHref(id.data, {
                before: page.nextCursor,
                budgetsBefore,
              })
            : null
        }
      />
    </main>
  );
}

const lineItems = z
  .array(
    z.object({
      description: z.string(),
      quantity: z.number().int(),
      unitPrice: z.string(),
    }),
  )
  .max(50);

function ReviewStatus({
  reference,
  review,
  applied,
}: {
  reference: string | null;
  review?: { id: string; status: string };
  applied: boolean;
}) {
  if (applied) return <p className="text-sm">Approval recorded</p>;
  if (!reference) return <p className="text-sm">No linked approval request</p>;
  if (!review) return <p className="text-sm">Linked review unavailable</p>;
  return (
    <p className="text-sm">
      <Link className="underline" href={`/approvals/${review.id}`}>
        Approval request
      </Link>
      {" · "}
      {review.status.replaceAll("_", " ")}
    </p>
  );
}
