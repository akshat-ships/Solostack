export type SetupDraft = { name: string; city: string; gst: boolean; gstin: string };

const FEE = 18000;
const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

/** A made-up invoice that shows where the details being typed will appear. */
export function InvoicePreview({ draft }: { draft: SetupDraft }) {
  const gst = draft.gst ? FEE * 0.18 : 0;
  const rows = [
    ["January reels", rupees(FEE)],
    ["GST", draft.gst ? rupees(gst) + " at 18%" : "Not applicable"],
    ["Pay with", "Your UPI or bank"],
  ];
  return (
    <figure>
      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex justify-between gap-4">
          <p className="min-w-0 [overflow-wrap:anywhere]">
            <strong className="font-semibold">{draft.name || "Your name"}</strong>
            {draft.city && <span className="block text-sm text-muted-foreground">{draft.city}</span>}
            {draft.gst && (
              <span className="block text-sm text-muted-foreground">
                GSTIN {draft.gstin || "goes here"}
              </span>
            )}
          </p>
          <p className="shrink-0 text-right text-sm text-muted-foreground">
            {draft.gst ? "Tax invoice" : "Invoice"}
          </p>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">Billed to</p>
        <p className="font-semibold">Mint & Co</p>
        <dl className="mt-3">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-t py-2.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-medium tabular-nums">{v}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t pt-2.5 font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{rupees(FEE + gst)}</dd>
          </div>
        </dl>
      </div>
      <figcaption className="mt-2 text-sm text-muted-foreground">
        A made-up example. Nothing is created yet.
      </figcaption>
    </figure>
  );
}
