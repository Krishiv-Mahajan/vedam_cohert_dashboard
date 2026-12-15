"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { procurementHref } from "./navigation";
import { saveProcurement } from "./actions";
import { Button } from "@/components/ui/button";

type Line = { description: string; quantity: number; unitPrice: string };
type BudgetFields = {
  description: string;
  category: string;
  currency: string;
  amount: string;
  cohortId: string | null;
};
const emptyLine = { description: "", quantity: 1, unitPrice: "" };
const categories = [
  "speakers",
  "merchandise",
  "events",
  "operations",
  "benefits",
  "other",
];
const field = "w-full rounded-md border bg-background p-2";

export function ProposalForm({
  id,
  revision,
  parent,
  budget,
  vendor,
  items,
  revising,
  apply,
  cohorts,
  programmeWide,
  basis,
  budgetsBefore,
}: {
  id: string;
  revision: number;
  parent?: string;
  budget?: BudgetFields;
  vendor?: string;
  items?: Line[];
  revising?: boolean;
  apply?: boolean;
  cohorts?: { id: string; name: string }[];
  programmeWide?: boolean;
  budgetsBefore?: string;
  basis?: { currency: string; amount: string; revision: number | null };
}) {
  const router = useRouter();
  const requestId = useRef(id);
  const submitting = useRef(false);
  const [lines, setLines] = useState(
    items?.length
      ? items.map((line, key) => ({ ...line, key }))
      : [{ ...emptyLine, key: 0 }],
  );
  const [nextKey, setNextKey] = useState(lines.length);
  const [pending, setPending] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <form
      method="post"
      className="space-y-3 rounded-lg border p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (submitting.current || needsRefresh) return;
        const values = new FormData(event.currentTarget);
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const action = apply
          ? "apply"
          : submitter?.getAttribute("value") === "submit"
            ? "submit"
            : "save";
        if (revising && action !== "submit") return;
        const get = (name: string) => String(values.get(name) ?? "");
        const fields = apply
          ? {}
          : parent
            ? {
                vendor: get("vendor"),
                basis: basis ?? null,
                items: lines.map(({ description, quantity, unitPrice }) => ({
                  description,
                  quantity,
                  unitPrice,
                })),
              }
            : {
                description: get("description"),
                category: get("category"),
                currency: get("currency"),
                amount: get("amount"),
                cohortId: revision
                  ? (budget?.cohortId ?? null)
                  : get("cohort") || null,
              };
        const proposalId = requestId.current || crypto.randomUUID();
        requestId.current = proposalId;
        submitting.current = true;
        setPending(true);
        setMessage("");
        try {
          const result = await saveProcurement({
            kind: parent ? "quote" : "budget",
            id: proposalId,
            parent: parent ?? null,
            expected: revision,
            action,
            fields,
          });
          if (result.error) {
            setMessage(result.error);
            return;
          }
          if (result.id !== proposalId) {
            setMessage(
              "The save could not be confirmed. Check the record before retrying.",
            );
            return;
          }
          setNeedsRefresh(true);
          if (!parent && !revision) {
            router.push(procurementHref(proposalId, { budgetsBefore }));
          } else {
            setNeedsRefresh(true);
            setMessage("Saved. Refreshing the proposal.");
            router.refresh();
          }
        } catch {
          setMessage(
            "The save could not be confirmed. Refresh and check the record before retrying.",
          );
        } finally {
          submitting.current = false;
          setPending(false);
        }
      }}
    >
      <fieldset className="space-y-3" disabled={pending || needsRefresh}>
        <legend className="font-medium">
          {apply
            ? "Record the approval on the proposal"
            : revising
              ? "Revise proposal for review"
              : revision
                ? "Edit proposal"
                : parent
                  ? "New quote"
                  : "New budget proposal"}
        </legend>
        {!apply &&
          (parent ? (
            <>
              <label className="block">
                Vendor
                <input
                  className={field}
                  name="vendor"
                  required
                  maxLength={300}
                  defaultValue={vendor}
                />
              </label>
              {lines.map((line, index) => (
                <div
                  key={line.key}
                  className="grid items-end gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]"
                >
                  <label>
                    Line {index + 1} description
                    <input
                      className={field}
                      required
                      maxLength={300}
                      value={line.description}
                      onChange={(e) =>
                        setLines(
                          lines.map((row) =>
                            row.key === line.key
                              ? { ...row, description: e.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    Quantity
                    <input
                      className={field}
                      type="number"
                      required
                      min="1"
                      max="999999"
                      value={line.quantity || ""}
                      onChange={(e) =>
                        setLines(
                          lines.map((row) =>
                            row.key === line.key
                              ? { ...row, quantity: Number(e.target.value) }
                              : row,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    Unit price
                    <input
                      className={field}
                      required
                      inputMode="decimal"
                      pattern="[0-9]{1,10}([.][0-9]{1,2})?"
                      value={line.unitPrice}
                      onChange={(e) =>
                        setLines(
                          lines.map((row) =>
                            row.key === line.key
                              ? { ...row, unitPrice: e.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={`Remove line ${index + 1}`}
                    disabled={lines.length === 1}
                    onClick={() =>
                      setLines(lines.filter((row) => row.key !== line.key))
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                disabled={lines.length >= 50}
                onClick={() => {
                  setLines([...lines, { ...emptyLine, key: nextKey }]);
                  setNextKey(nextKey + 1);
                }}
              >
                Add line
              </Button>
            </>
          ) : (
            <>
              {!revision && (
                <label className="block">
                  Financial scope
                  <select
                    className={field}
                    name="cohort"
                    required={!programmeWide}
                    defaultValue=""
                  >
                    {programmeWide ? (
                      <option value="">Programme-wide</option>
                    ) : (
                      <option value="" disabled>
                        Choose a cohort
                      </option>
                    )}
                    {cohorts?.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block">
                Description
                <input
                  className={field}
                  name="description"
                  required
                  maxLength={1000}
                  defaultValue={budget?.description}
                />
              </label>
              <label className="block">
                Category
                <select
                  className={field}
                  name="category"
                  defaultValue={budget?.category}
                >
                  {categories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                Currency code
                <input
                  className={field}
                  name="currency"
                  required
                  maxLength={3}
                  pattern="[A-Za-z]{3}"
                  defaultValue={budget?.currency}
                />
              </label>
              <label className="block">
                Proposed amount
                <input
                  className={field}
                  name="amount"
                  inputMode="decimal"
                  required
                  pattern="[0-9]{1,10}([.][0-9]{1,2})?"
                  defaultValue={budget?.amount}
                />
              </label>
            </>
          ))}
        <div className="flex flex-wrap gap-2">
          {apply ? (
            <Button type="submit">Record approval</Button>
          ) : (
            <>
              {!revising && (
                <Button type="submit" variant="outline" value="save">
                  Save draft
                </Button>
              )}
              <Button type="submit" value="submit">
                {revising ? "Resubmit for review" : "Submit for review"}
              </Button>
            </>
          )}
        </div>
      </fieldset>
      {message && <p role="status">{message}</p>}
      {needsRefresh && (
        <Button
          type="button"
          variant="outline"
          onClick={() => window.location.reload()}
        >
          Reload proposal
        </Button>
      )}
    </form>
  );
}
