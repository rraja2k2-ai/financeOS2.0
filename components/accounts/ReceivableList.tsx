import type { ReceivableBreakdown } from "@/services/finance/receivable-breakdown.service";

export function ReceivableList({
  breakdown,
}: {
  breakdown: ReceivableBreakdown;
}) {
  const { currency, byPerson, unassigned } = breakdown;
  const amount = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <div className="rounded-[var(--radius-md)] border border-border bg-card text-[13px]">
      {!byPerson.some((row) => row.amount > 0) && (
        <p className="p-3 text-muted-foreground">
          {unassigned
            ? "No named balance to collect."
            : "No payments outstanding."}
        </p>
      )}
      <dl className="divide-y divide-border">
        {byPerson.map((row) => (
          <div
            key={row.person}
            className="flex items-baseline justify-between gap-3 px-3 py-2.5"
          >
            <dt className="min-w-0 break-words font-semibold">
              {row.person}
              {row.amount < 0 && (
                <span className="ml-1 text-xs text-muted-foreground">
                  (credit)
                </span>
              )}
            </dt>
            <dd className="shrink-0 font-mono font-semibold tabular-nums">
              {currency} {amount.format(row.amount)}
            </dd>
          </div>
        ))}
        {unassigned !== 0 && (
          <div className="flex justify-between gap-3 bg-secondary/40 px-3 py-2.5 text-muted-foreground">
            <dt>Unassigned</dt>
            <dd className="shrink-0 font-mono tabular-nums">
              {currency} {amount.format(unassigned)}
            </dd>
          </div>
        )}
      </dl>
      {unassigned !== 0 && (
        <p className="px-3 py-2 text-xs text-muted-foreground">
          The balance includes amounts without a recorded name or balance
          adjustments. Check the account history before collecting.
        </p>
      )}
    </div>
  );
}
