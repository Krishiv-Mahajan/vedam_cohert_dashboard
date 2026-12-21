import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  LockKeyhole,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import type { WalletData } from "../types/wallet";
import { WALLET_HOLD_LIMIT } from "../types/wallet";
import {
  formatWalletAmount,
  formatWalletDate,
  walletEntryLabel,
  walletHref,
} from "../utils/wallet-history";

export function WalletView({ data }: { data: WalletData }) {
  const { balance, input, entries, detail } = data;
  const cards = [
    {
      label: "Contribution XP",
      value: balance?.xp ?? 0,
      unit: "XP",
      note: "Persistent recognition. Never spent on rewards.",
    },
    {
      label: "Posted VC",
      value: balance?.posted ?? 0,
      unit: "VC",
      note: "Posted credits less confirmed debits and reversals.",
    },
    {
      label: "Active holds",
      value: balance?.held ?? 0,
      unit: "VC",
      note: "Reserved for rewards. Not a final debit.",
    },
    {
      label: "Available VC",
      value: balance?.available ?? 0,
      unit: "VC",
      note: "Posted VC minus active holds.",
    },
  ];
  return (
    <div className="space-y-8">
      <section
        aria-label="Wallet balances"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-border bg-card p-5"
          >
            <h2 className="text-sm font-medium text-muted-foreground">
              {card.label}
            </h2>
            <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">
              {formatWalletAmount(card.value)}{" "}
              <span className="text-sm font-medium text-muted-foreground">
                {card.unit}
              </span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">{card.note}</p>
          </div>
        ))}
      </section>
      <p className="text-sm text-muted-foreground">
        VC is an internal catalogue reference. It cannot be transferred or
        exchanged for cash. Pending awards do not increase your balance until
        posted.
      </p>
      {data.pendingBonus && (
        <aside
          aria-label="Pending bonus"
          className="rounded-xl border border-border bg-muted p-5 text-sm"
        >
          <strong>First-merge bonus on hold.</strong> It is not included in
          posted or available VC. It will appear only after an authorized award
          is posted.
        </aside>
      )}
      {!balance && (
        <EmptyState
          icon={Wallet}
          title="Your wallet is ready for its first award"
          description="There are no posted wallet records yet. An authorized contribution award will create your wallet; learning completion alone does not create XP or VC."
        />
      )}
      <section aria-labelledby="wallet-history-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="wallet-history-heading" className="text-xl font-semibold">
              Transaction history
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Posted entries, newest first. Times shown in India Standard Time.
            </p>
          </div>
          <nav aria-label="Choose wallet ledger" className="flex gap-2">
            {(["vc", "xp"] as const).map((ledger) => (
              <Button
                className="min-h-11"
                key={ledger}
                variant={input.ledger === ledger ? "default" : "outline"}
                asChild
              >
                <Link
                  href={walletHref({ ledger })}
                  aria-current={input.ledger === ledger ? "page" : undefined}
                >
                  {ledger.toUpperCase()} history
                </Link>
              </Button>
            ))}
          </nav>
        </div>
        {entries.length === 0 ? (
          <EmptyState
            icon={ReceiptText}
            title={
              input.before
                ? "No older entries"
                : `No ${input.ledger.toUpperCase()} transactions yet`
            }
            description="Only posted transactions appear here. Holds are listed separately below."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                {input.ledger.toUpperCase()} ledger entries
              </caption>
              <thead className="border-b border-border bg-muted">
                <tr>
                  <th scope="col" className="p-4">
                    Entry
                  </th>
                  <th scope="col" className="p-4">
                    Posted at (IST)
                  </th>
                  <th scope="col" className="p-4 text-right">
                    Amount
                  </th>
                  <th scope="col" className="p-4">
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="p-4 font-medium">
                      {walletEntryLabel(entry.kind)}
                    </td>
                    <td className="p-4 whitespace-nowrap text-muted-foreground">
                      {formatWalletDate(entry.created_at)}
                    </td>
                    <td className="p-4 text-right font-semibold whitespace-nowrap tabular-nums">
                      {formatWalletAmount(entry.amount, input.ledger, true)}
                    </td>
                    <td className="p-4">
                      <Link
                        className="inline-flex min-h-11 items-center text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring"
                        href={`${walletHref({ ...input, entry: entry.id })}#wallet-entry-heading`}
                        aria-label={`View ${walletEntryLabel(entry.kind).toLowerCase()} of ${formatWalletAmount(entry.amount, input.ledger, true)}`}
                      >
                        View entry
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <nav
          aria-label="Wallet history pages"
          className="flex flex-wrap justify-between gap-3"
        >
          {input.before ? (
            <Button asChild variant="outline" className="min-h-11">
              <Link href={walletHref({ ledger: input.ledger })}>
                <ArrowLeft aria-hidden="true" />
                Latest entries
              </Link>
            </Button>
          ) : (
            <span />
          )}
          {data.nextCursor && (
            <Button asChild variant="outline" className="min-h-11">
              <Link
                href={walletHref({
                  ledger: input.ledger,
                  before: data.nextCursor,
                })}
              >
                Older entries
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          )}
        </nav>
      </section>
      {data.entryUnavailable && (
        <p
          role="status"
          className="rounded-xl border border-border bg-muted p-4 text-sm"
        >
          This entry is unavailable in your selected wallet ledger.
        </p>
      )}
      {detail && (
        <section
          aria-labelledby="wallet-entry-heading"
          className="rounded-xl border border-border bg-card p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="wallet-entry-heading" className="text-xl font-semibold">
              Entry details
            </h2>
            <Link
              href={walletHref({ ledger: input.ledger, before: input.before })}
              className="inline-flex min-h-11 items-center text-sm text-primary underline"
            >
              Close details
            </Link>
          </div>
          <p className="mt-2 text-lg font-semibold">
            {walletEntryLabel(detail.entry.kind)} ·{" "}
            {formatWalletAmount(detail.entry.amount, input.ledger, true)}
          </p>
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
            <Detail label="Entry ID" value={detail.entry.id} />
            <Detail
              label="Posted at (IST)"
              value={formatWalletDate(detail.entry.created_at)}
            />
            {detail.award && (
              <>
                <Detail
                  label="Original contribution tier"
                  value={detail.award.tier}
                />
                <Detail
                  label="Award issued (IST)"
                  value={formatWalletDate(detail.award.issued_at)}
                />
              </>
            )}
            {detail.correction && (
              <>
                <Detail
                  label="Correction outcome"
                  value={
                    detail.correction.new_tier
                      ? `Retiered to ${detail.correction.new_tier}`
                      : "Award withdrawn"
                  }
                />
                <Detail
                  label="Correction reason"
                  value={detail.correction.reason}
                />
                <Detail
                  label="Corrected at (IST)"
                  value={formatWalletDate(detail.correction.created_at)}
                />
                {detail.correction.appeal_decision_id && (
                  <Detail
                    label="Appeal decision reference"
                    value={detail.correction.appeal_decision_id}
                  />
                )}
              </>
            )}
            {detail.original && (
              <>
                <Detail
                  label="Original entry context"
                  value={`${walletEntryLabel(detail.original.kind)} · ${formatWalletAmount(detail.original.amount, input.ledger, true)}`}
                />
                <Detail label="Original entry ID" value={detail.original.id} />
              </>
            )}
            {detail.award && (
              <Detail label="Award reference" value={detail.award.id} />
            )}
            {detail.correction && (
              <Detail
                label="Correction reference"
                value={detail.correction.id}
              />
            )}
            {detail.entry.reverses_transaction_id && (
              <Detail
                label="Reverses entry"
                value={detail.entry.reverses_transaction_id}
              />
            )}
            {detail.entry.policy_version_id && (
              <Detail
                label="Policy version"
                value={detail.entry.policy_version_id}
              />
            )}
            {detail.reservation && (
              <>
                <Detail label="Reservation" value={detail.reservation.id} />
                <Detail
                  label="Reservation status"
                  value={detail.reservation.status.replaceAll("_", " ")}
                />
                <Detail
                  label="Reserved price"
                  value={formatWalletAmount(detail.reservation.vc_price, "vc")}
                />
                <Detail
                  label="Request reference"
                  value={detail.reservation.request_id}
                />
                {detail.reservation.fulfilled_at && (
                  <Detail
                    label="Fulfilled at (IST)"
                    value={formatWalletDate(detail.reservation.fulfilled_at)}
                  />
                )}
              </>
            )}
            {detail.entry.reason && (
              <Detail label="Ledger reason" value={detail.entry.reason} />
            )}
          </dl>
        </section>
      )}
      <section aria-labelledby="wallet-holds-heading" className="space-y-4">
        <h2
          id="wallet-holds-heading"
          className="flex items-center gap-2 text-xl font-semibold"
        >
          <LockKeyhole className="size-5 text-primary" aria-hidden="true" />
          Active VC holds
        </h2>
        <p className="text-sm text-muted-foreground">
          A hold reduces available VC. Only confirmed fulfillment creates a
          final debit; cancellation releases the hold.
        </p>
        {data.holds.length === 0 ? (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            No active holds.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {data.holds.map((hold) => (
              <li
                key={hold.id}
                className="flex flex-col justify-between gap-2 p-5 sm:flex-row"
              >
                <div>
                  <p className="font-medium">Reward reservation</p>
                  <p className="mt-1 text-xs break-all text-muted-foreground">
                    {hold.reservation_id}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Held since {formatWalletDate(hold.created_at)}
                  </p>
                </div>
                <p className="text-sm font-semibold tabular-nums">
                  {formatWalletAmount(hold.amount, "vc")} held
                </p>
              </li>
            ))}
          </ul>
        )}
        {data.moreHolds && (
          <p className="text-sm text-muted-foreground">
            Showing the latest {WALLET_HOLD_LIMIT} active holds. All active
            holds are included in the balance above.
          </p>
        )}
      </section>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words whitespace-pre-wrap">{value}</dd>
    </div>
  );
}
