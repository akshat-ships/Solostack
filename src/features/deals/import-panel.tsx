"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money, type Deal, type RecordSet } from "./model";
import { sampleSheet, sheetHeader, stageSheet, validateBatch } from "./import";

export function ImportPanel({
  today,
  existing,
  invoices,
  commit,
  demo,
}: {
  today: string;
  existing: Deal[];
  invoices: string[];
  commit: (rows: RecordSet[]) => Promise<void>;
  demo: boolean;
}) {
  const [input, setInput] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = stageSheet(input, existing, invoices);
  const ready = preview.rows.filter((row) => row.change);
  const checked = ready.filter((row) => selected.includes(row.line));
  const sum = checked.reduce((n, row) => n + row.change!.offer.fee, 0);
  function replace(text: string) {
    setInput(text);
    setSelected([]);
    setError("");
  }
  async function confirm() {
    if (busy || !checked.length) return;
    setBusy(true);
    setError("");
    try {
      const rows = checked.map(({ change }) => ({
        id: crypto.randomUUID(),
        entries: [{ on: today, change: change! }],
      }));
      await commit(validateBatch(rows, today));
    } catch {
      setError("Check the selected rows and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-lg border bg-card p-4 sm:p-6 space-y-4">
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Paste from a spreadsheet</h2>
          <p className="text-sm text-muted-foreground">
            Copy up to 50 external balances with headings from Sheets, Excel or a CSV. Use the remaining
            INR amount after earlier payments.
          </p>
          <p className="rounded-lg bg-muted p-3 font-mono text-sm">{sheetHeader}</p>
          <p className="text-sm text-muted-foreground">
            Leave unknown dates blank. Use a short source label. Remove account details and contact
            information. Only selected rows are added.
          </p>
          {demo && (
            <Button
              disabled={busy || !!input}
              className="min-h-11"
              variant="outline"
              onClick={() => replace(sampleSheet)}
            >
              Try sample rows
            </Button>
          )}
        </div>
        <div className="min-w-0 space-y-2 lg:col-span-2">
          <label className="grid gap-2 font-medium text-sm">
            Spreadsheet rows
            <textarea
              disabled={busy}
              value={input}
              onChange={(e) => replace(e.target.value)}
              rows={7}
              placeholder={sampleSheet.split("\n").slice(0, 2).join("\n")}
              className="min-w-0 w-full rounded-lg border bg-background p-3 font-mono text-base font-normal focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          {input && (
            <Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => replace("")}>
              Clear sheet
            </Button>
          )}
        </div>
      </div>
      {preview.error && (
        <p role="alert" className="text-warning-strong">
          {preview.error}
        </p>
      )}
      {preview.rows.length > 0 && (
        <>
          <div className="flex flex-wrap justify-between gap-2 items-center border-t pt-3">
            <p role="status" className="text-sm">
              {ready.length} ready · {preview.rows.length - ready.length} to check
            </p>
            <Button
              className="min-h-11"
              variant="outline"
              disabled={busy || !ready.length}
              onClick={() =>
                setSelected(checked.length === ready.length ? [] : ready.map((r) => r.line))
              }
            >
              {checked.length && checked.length === ready.length
                ? "Clear selection"
                : "Select ready rows"}
            </Button>
          </div>
          <div className="divide-y border-y">
            {preview.rows.map((row) => (
              <label
                key={row.line}
                className="grid items-center gap-3 py-4 text-sm grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto]"
              >
                <input
                  type="checkbox"
                  className="size-5"
                  disabled={busy || !row.change}
                  checked={selected.includes(row.line)}
                  onChange={(e) =>
                    setSelected(
                      e.currentTarget.checked
                        ? [...selected, row.line]
                        : selected.filter((n) => n !== row.line),
                    )
                  }
                />
                <span>
                  <span className="text-muted-foreground">Row {row.line} · </span>
                  <strong>{row.name}</strong>
                  <span className="block">{row.payer}</span>
                </span>
                {row.change ? (
                  <>
                    <span className="col-start-2 sm:col-start-auto">
                      {row.change.offer.scope}
                      <span className="block text-muted-foreground">{row.change.source}</span>
                    </span>
                    <span className="col-start-2 sm:col-start-auto sm:text-right">
                      <span className="font-semibold tabular-nums">{money(row.change.offer.fee)}</span>
                      <span className="block text-muted-foreground">
                        {row.change.opening?.due ? "Due " + row.change.opening.due : "No agreed date"}
                      </span>
                    </span>
                  </>
                ) : (
                  <span className="col-start-2 text-warning-strong sm:col-start-3 sm:col-span-2">
                    {row.issue}
                  </span>
                )}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-4 items-center justify-between">
            <div>
              <p className="font-medium">
                {checked.length} selected · {money(sum)}
              </p>
              <p className="text-sm text-muted-foreground">
                Confirm the balances and check for matching Stackivo invoices. Contact stays unconfirmed.
              </p>
            </div>
            <Button className="min-h-11" onClick={confirm} disabled={busy || !checked.length}>
              {busy ? "Adding…" : "Add selected balances"}
              <ArrowRight />
            </Button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
