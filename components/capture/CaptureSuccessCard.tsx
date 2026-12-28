import { touchesReceivable } from "@/constants/accounts";
import { cn } from "@/lib/utils";
import { TRANSACTION_TYPES } from "@/constants/transaction-types";

/** Read-only summary shown on the success card — deliberately narrow, just what the card displays. */
export type CaptureSuccessSummary = {
  merchant: string | null;
  currency: string | null;
  total: number | null;
  itemCount: number;
  transactionDate: string | null;
  account: string | null;
  category: string | null;
  /** Transaction UX Final Polish, Part 3 — which type-specific rows to show below. */
  transactionType: string | null;
  /** Resolved destination account name for TRANSFER/INCOME — null whenever the AI's
   *  suggestion didn't resolve to a real account (an External Transfer, or no match).
   *  Never displayed as a fallback to `merchant` — see typeSpecificRows() below, which
   *  mirrors ReviewScreen's isInternalTransfer logic exactly so the two screens always
   *  agree on what's actually resolved vs. still just raw merchant/external-party text. */
  destinationAccount: string | null;
  /** account_type of destinationAccount above, when resolved — null otherwise. Lending /
   *  Receivables carve-out: a "LoanToOthers" destination still has a real counterparty
   *  (mirrors ReviewScreen's/resolveMerchantForSave's own carve-out), so typeSpecificRows()
   *  shows both the Destination Account AND the counterparty for that one case. */
  sourceAccountType?: string | null;
  destinationAccountType: string | null;
};

function fmtAmount(currency: string | null, total: number | null): string {
  if (total === null) return "—";
  const formatted = total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${currency} ${formatted}` : formatted;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Premium post-save success card (Capture success redesign) — replaces the old
 * auto-close-and-navigate behavior. The transaction is already saved by the time this
 * renders; this is purely a calm confirmation + a choice, never a gate.
 */
export function CaptureSuccessCard({
  thumbnailUrl,
  summary,
  loading,
  error,
  onRetry,
  onReview,
  reviewBusy,
  onContinue,
  onDone,
}: {
  thumbnailUrl: string | null;
  summary: CaptureSuccessSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onReview: () => void;
  reviewBusy: boolean;
  /** Capture Complete Workflow (Transaction Workspace Final UX Polish) — resets the modal
   *  for the next receipt without closing it, for batch capture sessions. */
  onContinue: () => void;
  /** "Exit Capture" — leaves Capture and returns to the app. Same behavior as the old
   *  "Done": closes, no navigation anywhere. */
  onDone: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col justify-center py-8">
      <div className="animate-in fade-in zoom-in-95 duration-300 mx-auto w-full max-w-[360px]">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <p className="mt-3 text-[15px] font-bold text-primary">Saved Successfully</p>
        </div>

        <div className="mt-5 overflow-hidden rounded-[var(--radius-lg)] border border-border bg-card">
          {thumbnailUrl && (
            <div className="border-b border-border bg-secondary/40 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview, next/image can't optimize it */}
              <img src={thumbnailUrl} alt="Receipt" className="mx-auto h-28 w-auto rounded-md border border-border object-contain" />
            </div>
          )}

          {loading ? (
            <div className="p-5 text-center text-[12.5px] text-muted-foreground">Loading details…</div>
          ) : error ? (
            <div className="flex flex-col items-center gap-2 p-5 text-center">
              <p className="text-[12.5px] text-muted-foreground">{error}</p>
              <button type="button" onClick={onRetry} className="text-[12.5px] font-semibold text-primary">
                Try Again
              </button>
            </div>
          ) : summary ? (
            <div className="divide-y divide-border">
              <SummaryRow label="Total Amount" value={fmtAmount(summary.currency, summary.total)} mono />
              <SummaryRow label="Items" value={String(summary.itemCount)} />
              <SummaryRow label="Receipt Date" value={fmtDate(summary.transactionDate)} />
              {typeSpecificRows(summary)}
            </div>
          ) : null}
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onReview}
            disabled={reviewBusy}
            className="w-full rounded-[var(--radius-md)] bg-primary py-3 text-[14.5px] font-semibold text-primary-foreground disabled:opacity-50"
          >
            {reviewBusy ? "Loading…" : "Review Transaction"}
          </button>
          {/* Capture Complete Workflow — batch capture never has to leave the modal;
              Exit Capture (previously "Done") stays the way out. */}
          <button
            type="button"
            onClick={onContinue}
            className="w-full rounded-[var(--radius-md)] border border-border bg-card py-3 text-[14px] font-semibold"
          >
            Continue Capturing
          </button>
          <button type="button" onClick={onDone} className="w-full py-1 text-[12.5px] font-semibold text-muted-foreground">
            Exit Capture
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Type-specific rows below the universal Total/Items/Date (Transaction UX Final Polish,
 * Part 3) — an Expense-only "Category" row for every type was the bug this fixes. Never a
 * separate title-generation path: this only decides which FIELDS to show, not how a
 * title/merchant is phrased — that's activity-format.tsx's transactionTitle(), used by
 * every other transaction display.
 */
function typeSpecificRows(summary: CaptureSuccessSummary) {
  switch (summary.transactionType) {
    case TRANSACTION_TYPES.INCOME:
      return (
        <>
          <SummaryRow label="Received From" value={summary.merchant ?? "—"} />
          {summary.destinationAccount && <SummaryRow label="Destination Account" value={summary.destinationAccount} />}
          <SummaryRow label="Type" value="Income" />
        </>
      );
    case TRANSACTION_TYPES.TRANSFER: {
      // Mirrors ReviewScreen's isInternalTransfer: only show "Destination Account" when
      // it actually resolved to a real account. Otherwise this is an External Transfer —
      // show the merchant field under its own type label ("External Party"), never
      // relabeled as a resolved destination that was never actually matched.
      // Lending / Receivables carve-out: a "LoanToOthers" destination resolves to a real
      // account (Receivables) but still has a real external counterparty behind it — show
      // BOTH rows, never just Destination Account alone, so the person isn't lost.
      const isReceivable = touchesReceivable(summary.sourceAccountType, summary.destinationAccountType);
      return (
        <>
          <SummaryRow label="Type" value="Transfer" />
          <SummaryRow label="Source Account" value={summary.account ?? "—"} />
          {summary.destinationAccount && <SummaryRow label="Destination Account" value={summary.destinationAccount} />}
          {(!summary.destinationAccount || isReceivable) && (
            <SummaryRow label="External Party" value={summary.merchant ?? "—"} />
          )}
        </>
      );
    }
    case TRANSACTION_TYPES.REFUND:
      return (
        <>
          <SummaryRow label="Merchant" value={summary.merchant ?? "—"} />
          <SummaryRow label="Account" value={summary.account ?? "—"} />
          <SummaryRow label="Type" value="Refund" />
        </>
      );
    case TRANSACTION_TYPES.ADJUSTMENT:
      return (
        <>
          <SummaryRow label="Reference" value={summary.merchant ?? "—"} />
          <SummaryRow label="Type" value="Adjustment" />
        </>
      );
    case TRANSACTION_TYPES.EXPENSE:
    default:
      return (
        <>
          <SummaryRow label="Merchant" value={summary.merchant ?? "—"} />
          <SummaryRow label="Account" value={summary.account ?? "—"} />
          <SummaryRow label="Category" value={summary.category ?? "—"} />
        </>
      );
  }
}

function SummaryRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <span className="text-[12.5px] text-muted-foreground">{label}</span>
      <span className={cn("text-[13.5px] font-semibold", mono && "font-mono tabular-nums")}>{value}</span>
    </div>
  );
}
