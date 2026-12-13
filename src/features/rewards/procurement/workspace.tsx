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
  procurementReconciliationPath,
  reconciliationPageQuery,
} from "./navigation";
import { ProposalForm } from "./form";
import { procurementScope } from "./access";
import { SpendingForm } from "./spending-form";

const pageSize = 25;
const budgetFields =
  "id,created_at,cohort_id,category,description,currency,proposed_amount,approved_amount,status,approval_request_id,proposal_revision,created_by";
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

  const auth = await getUserAuthorization(db, user.id);
  const scope = procurementScope(auth);
  const recordingScope = procurementScope({
    ...auth,
    activeRoles: auth.activeRoles.filter(
      (grant) => grant.role === "finance_lead",
    ),
  });
  if (!scope) redirect("/access-denied");

  // A user can also hold an event-operations grant. Keep its wider session
  // budget visibility out of this workspace by limiting reads to finance scope.
  const budgetQuery = db.from("budget_lines").select(budgetFields);
  return {
    db,
    user,
    scope,
    recordingScope,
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
      {scope.kind === "global" && (
        <Link className="underline" href={procurementReconciliationPath}>
          Monthly reconciliation
        </Link>
      )}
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

async function SpendingActivity({
  db,
  budgetId,
  context,
  canRecord,
}: {
  db: Awaited<ReturnType<typeof createClient>>;
  budgetId: string;
  context: z.infer<typeof procurementBudgetQuery>;
  canRecord: boolean;
}) {
  const kinds = ["commitment", "actual"] as const;
  const activity = await Promise.all(
    kinds.map((kind) => {
      const cursor = pagePosition(
        kind === "commitment"
          ? context.commitmentsBefore
          : context.actualBefore,
      );
      let query = db
        .from("expenditures")
        .select(
          "id,amount,currency,invoice_reference,commitment_id,quote_id,created_at:recorded_at,quote:quotes!expenditures_quote_id_fkey(vendor)",
        )
        .eq("budget_line_id", budgetId)
        .eq("kind", kind)
        .order("recorded_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(pageSize + 1);
      if (cursor) {
        query = query.or(
          `recorded_at.lt.${cursor.at},and(recorded_at.eq.${cursor.at},id.lt.${cursor.id})`,
        );
      }
      return query;
    }),
  );

  const commitments = (activity[0].data ?? [])
    .slice(0, pageSize)
    .map(({ id }) => id);
  const linked = commitments.length
    ? await db.rpc("procurement_linked_invoices", {
        p_budget: budgetId,
        p_commitments: commitments,
      })
    : { data: [], error: null };

  const linkedCommitments = new Set<string>(linked.data ?? []);

  return (
    <section className="space-y-4" aria-labelledby="spending-activity">
      <h2 id="spending-activity" className="text-xl font-semibold">
        Spending activity
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        {activity.map((result, index) => {
          const kind = kinds[index];
          const page = cataloguePage(result.data ?? [], pageSize);
          const cursorKey =
            kind === "commitment" ? "commitmentsBefore" : "actualBefore";
          return (
            <div key={kind} className="space-y-2 rounded-md border p-4">
              <h3 className="font-medium">
                {kind === "commitment" ? "Commitments" : "Actual spend"}
              </h3>
              {result.error ? (
                <p role="alert">Records could not be loaded. Try refreshing.</p>
              ) : result.data.length === 0 ? (
                <p>No records yet.</p>
              ) : (
                <ul className="divide-y">
                  {page.items.map((record) => (
                    <li key={record.id} className="space-y-1 py-2">
                      <p className="font-medium break-words">
                        {record.quote?.vendor ?? "Vendor unavailable"}
                      </p>
                      {(kind === "commitment" || record.commitment_id) && (
                        <p className="text-sm break-all">
                          Commitment{" "}
                          <span className="font-mono">
                            {kind === "commitment"
                              ? record.id
                              : record.commitment_id}
                          </span>
                        </p>
                      )}
                      {record.quote_id && (
                        <Link
                          className="text-sm break-all underline"
                          href={procurementHref(budgetId, {
                            ...context,
                            quote: record.quote_id,
                          })}
                        >
                          Quote {record.quote_id}
                        </Link>
                      )}
                      <p>{amount(record.amount, record.currency)}</p>
                      <time
                        className="text-sm text-muted-foreground"
                        dateTime={record.created_at}
                      >
                        {new Intl.DateTimeFormat("en-IN", {
                          dateStyle: "medium",
                          timeZone: "Asia/Kolkata",
                        }).format(new Date(record.created_at))}
                      </time>
                      {kind === "commitment" && (
                        <>
                          <p>
                            {linked.error
                              ? "Invoice status unavailable"
                              : linkedCommitments.has(record.id)
                                ? "Invoice recorded"
                                : "No linked invoice"}
                          </p>
                          {canRecord && (
                            <SpendingForm
                              budget={budgetId}
                              source={record.id}
                              kind="actual"
                              currency={record.currency}
                            />
                          )}
                        </>
                      )}
                      {kind === "actual" && (
                        <p className="break-words">
                          {record.invoice_reference?.trim()
                            ? `Invoice ${record.invoice_reference.trim()}`
                            : "Invoice reference missing"}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <NextPage
                href={
                  page.nextCursor
                    ? procurementHref(budgetId, {
                        ...context,
                        [cursorKey]: page.nextCursor,
                      })
                    : null
                }
              />
            </div>
          );
        })}
      </div>
    </section>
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
  const { db, budgets, user, recordingScope } = await financeContext(path);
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
  const canRecord =
    recordingScope?.kind === "global" ||
    (recordingScope?.kind === "cohort" &&
      source.cohort_id !== null &&
      recordingScope.cohortIds.includes(source.cohort_id));
  const approvedQuotes = page.items
    .filter((quote) => quote.status === "approved")
    .map((quote) => quote.id);
  const [commitments, spendingRequests] = approvedQuotes.length
    ? await Promise.all([
        db
          .from("expenditures")
          .select("quote_id")
          .eq("budget_line_id", source.id)
          .eq("kind", "commitment")
          .in("quote_id", approvedQuotes),
        db
          .from("commitment_requests")
          .select(
            "id,quote_id,approval_request_id,approval_requests!inner(status,payload)",
          )
          .eq("budget_line_id", source.id)
          .in("quote_id", approvedQuotes)
          .in("approval_requests.status", ["submitted", "approved"])
          .eq("approval_requests.request_version", 1),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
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
      {source.approved_amount !== null && (
        <p>Approved budget {amount(source.approved_amount, source.currency)}</p>
      )}
      <SpendingActivity
        db={db}
        budgetId={source.id}
        context={parsed.data}
        canRecord={canRecord}
      />
      {(requests.error || currentReviews.error) && (
        <p role="alert">Review status could not be loaded.</p>
      )}
      {renewBudget && source.status === "proposed" && (
        <p>The budget needs fresh review before approval can be recorded.</p>
      )}
      {selectedQuote && (
        <Link
          className="underline"
          href={procurementHref(source.id, {
            before,
            budgetsBefore,
            commitmentsBefore: parsed.data.commitmentsBefore,
            actualBefore: parsed.data.actualBefore,
          })}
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
      {(commitments.error || spendingRequests.error) && (
        <p role="alert">Commitment status could not be loaded.</p>
      )}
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
            const committed = commitments.data?.some(
              (record) => record.quote_id === quote.id,
            );
            const spendingRequest = spendingRequests.data?.find((record) => {
              const payload = record.approval_requests.payload;
              return (
                record.quote_id === quote.id &&
                payload !== null &&
                typeof payload === "object" &&
                !Array.isArray(payload) &&
                payload.budget_approval === source.approval_request_id &&
                payload.quote_approval === quote.approval_request_id &&
                payload.quote_revision === revision
              );
            });
            const renew = needsReview(review);
            const lines = lineItems.safeParse(quote.line_items);
            const editable =
              revision &&
              source.status !== "closed" &&
              quote.submitted_by === user.id &&
              (quote.status !== "approved" ||
                (renew && !committed && !commitments.error)) &&
              (!quote.approval_request_id ||
                review?.status === "changes_requested" ||
                renew);
            return (
              <li key={quote.id} className="space-y-2 p-4">
                <p className="font-medium break-words">{quote.vendor}</p>
                <p>Quoted total {amount(quote.total_amount, quote.currency)}</p>
                {committed && <p>Commitment recorded</p>}
                {!committed && spendingRequest && (
                  <ReviewStatus
                    reference={spendingRequest.approval_request_id}
                    review={{
                      id: spendingRequest.approval_request_id,
                      status: spendingRequest.approval_requests.status,
                    }}
                    applied={false}
                  />
                )}
                {canRecord &&
                  source.status === "approved" &&
                  quote.status === "approved" &&
                  source.approval_request_id &&
                  current.has(source.approval_request_id) &&
                  quote.approval_request_id &&
                  current.has(quote.approval_request_id) &&
                  revision &&
                  !committed &&
                  !commitments.error &&
                  !spendingRequests.error &&
                  (spendingRequest?.approval_requests.status === "submitted" ? (
                    <p>Waiting for independent finance signoff</p>
                  ) : (
                    <SpendingForm
                      kind="commitment"
                      budget={source.id}
                      source={quote.id}
                      amount={quote.total_amount.toFixed(2)}
                      requestId={spendingRequest?.id}
                    />
                  ))}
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
                commitmentsBefore: parsed.data.commitmentsBefore,
                actualBefore: parsed.data.actualBefore,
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

export async function ProcurementReconciliation({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = reconciliationPageQuery.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const currentMonth = new Date().toISOString().slice(0, 7);
  const month = parsed.data.month ?? currentMonth;
  if (month > currentMonth) notFound();
  const path = `${procurementReconciliationPath}?${new URLSearchParams({ month })}`;
  const { db, scope } = await financeContext(path);
  if (scope.kind !== "global") redirect("/access-denied");
  const result = await db.rpc("procurement_monthly_reconciliation", {
    p_month: `${month}-01`,
  });
  const rows = result.data ?? [];
  const csv = [
    ["Month (UTC)", "Section", "Metric", "Unit", "Total"],
    ...rows.map((row) => [month, row.section, row.metric, row.unit, row.total]),
  ]
    .map((columns) => columns.join(","))
    .join("\r\n");

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <Link className="underline" href={procurementHref()}>
        All budgets
      </Link>
      <h1 className="text-2xl font-semibold">Monthly reconciliation</h1>
      <form className="flex items-end gap-4">
        <label className="grid gap-1">
          Reporting month (UTC)
          <input
            className="rounded-md border bg-background p-2"
            required
            name="month"
            type="month"
            min="2000-01"
            max={currentMonth}
            defaultValue={month}
          />
        </label>
        <button className="rounded-md border px-3 py-2">View month</button>
      </form>
      {result.error ? (
        <p role="alert">The report could not be loaded. Try refreshing.</p>
      ) : (
        <>
          <a
            className="underline"
            download={`reconciliation-${month}.csv`}
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
          >
            Download CSV
          </a>
          <table className="w-full text-left">
            <caption className="sr-only">Reconciliation for {month}</caption>
            <thead>
              <tr>
                <th scope="col">Section</th>
                <th scope="col">Metric</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  className="border-t"
                  key={`${row.section}:${row.metric}:${row.unit}`}
                >
                  <td>{row.section}</td>
                  <td>{row.metric.replaceAll("_", " ")}</td>
                  <td>
                    {row.total} {row.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </main>
  );
}
