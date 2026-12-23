import { formatMoney } from "@/lib/format";

/** How much of the GST registration limit this year's invoices have used. */
export function GstGauge({ turnover, limit }: { turnover: number; limit: number }) {
  const share = limit > 0 ? Math.min(1, Math.max(0, turnover / limit)) : 0;
  const arc = "M 20 110 A 90 90 0 0 1 200 110";
  return (
    <section className="space-y-3 rounded-2xl border bg-crew-collectant-panel p-5">
      <h2 className="text-lg font-semibold">How close you are to GST</h2>
      <div className="relative mx-auto max-w-64">
        <svg viewBox="0 0 220 125" aria-hidden className="w-full" fill="none" strokeLinecap="round">
          <path d={arc} className="stroke-muted" strokeWidth="22" />
          {share > 0 && (
            <path
              d={arc}
              pathLength={100}
              strokeDasharray={`${share * 100} 200`}
              className="stroke-crew-collectant-solid"
              strokeWidth="22"
            />
          )}
        </svg>
        <p className="absolute inset-x-0 bottom-0 text-center">
          <span className="figure block text-2xl font-bold">{formatMoney(turnover, "INR")}</span>
          <span className="text-sm text-crew-collectant-ink">
            of {formatMoney(limit, "INR")} this year
          </span>
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        This counts only invoices in Stackivo. The limit covers all your income, and it is lower in some
        states. Check with your CA before you cross it.
      </p>
    </section>
  );
}
