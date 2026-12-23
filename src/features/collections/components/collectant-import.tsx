"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/format";
import type { ImportPreview } from "../collectant-import";

const template = "payer,reference,outstanding,currency,due,blocker,payerEvidence,contactStatus,contactSource,refused,statement\r\n";
type Props = { action: (csv: string, selection?: unknown) => Promise<ImportPreview | { error: string } | { saved: number }> };

export function CollectantImport({ action }: Props) {
  const [csv, setCSV] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, select] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(0);
  const ready = preview?.rows.filter(r => !r.issue && r.intake).map(r => r.line) ?? [];
  const totals = new Map<string, number>();
  for (const { intake, line } of preview?.rows ?? []) {
    if (intake && selected.includes(line)) totals.set(intake.currency, (totals.get(intake.currency) ?? 0) + intake.cashDueMinor);
  }
  function reset(text: string) {
    setCSV(text);
    setPreview(null);
    select([]);
    setMessage("");
    setSaved(0);
  }
  async function load(file: File) {
    reset("");
    setBusy(true);
    try {
      if (file.size > 131072) return setMessage("Choose a file up to 128 KB.");
      reset(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
    } catch { setMessage("Choose a UTF-8 CSV file."); }
    finally { setBusy(false); }
  }
  async function submit() {
    setBusy(true);
    setMessage("");
    try {
      const result = await action(csv, preview ? { lines: selected, token: preview.token } : undefined);
      if ("error" in result) { reset(csv); setMessage(result.error); }
      else if ("saved" in result) { reset(""); setSaved(result.saved); }
      else { setPreview(result); select([]); }
    } catch { reset(csv); setMessage("Check the case list and preview again. The server response was lost."); }
    finally { setBusy(false); }
  }
  return <fieldset disabled={busy} aria-busy={busy} className="min-w-0 space-y-4 text-sm">
    <h2 className="text-lg font-semibold">Import outstanding invoices</h2>
    <p>Use up to 100 fictional invoices per file. Include payer, reference, outstanding balance, currency and due date (YYYY-MM-DD). Use decimal amounts without thousands separators.</p>
    <div className="flex flex-wrap items-center gap-3">
      <Button asChild variant="outline" size="lg"><a download="collectant-invoices.csv"
        href={"data:text/csv;charset=utf-8," + encodeURIComponent(template)}>Download template</a></Button>
      <label htmlFor="invoice-file" className="font-medium">Choose a CSV or paste below</label>
      <Input id="invoice-file" type="file" accept=".csv,text/csv" className="h-11 max-w-xs"
        onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void load(file); }} />
    </div>
    <details className="space-y-2 text-muted-foreground">
      <summary className="cursor-pointer font-medium">Optional columns and accepted values</summary>
      <p>Use INR, USD, EUR or GBP. For blocker, use unknown, missing_document, approval_pending, cash_shortfall, agency_dependency or unresponsive.</p>
      <p>Enter payerEvidence only after confirming the contracting payer. Use authorized or objected for contactStatus and give a contactSource. Leave both empty to check later.</p>
      <p>Include refused and statement together for partial or full refusals. Quote fields containing commas. Keep each invoice on one line.</p>
    </details>
    <Textarea aria-label="Invoice CSV" className="font-mono" rows={5} value={csv} placeholder={template} onChange={e => reset(e.target.value)} />
    {message && <p role="alert" className="text-destructive-strong">{message}</p>}
    {saved > 0 && <p role="status">{saved} cases saved. <a className="underline" href="/dashboard/collections/cases">Open cases</a></p>}
    {!preview ? <Button type="button" size="lg" disabled={!csv.trim()} onClick={submit}>Preview invoices</Button> : <>
      <p role="status">{ready.length} ready · {preview.rows.length - ready.length} blocked. Editing the CSV clears the selection.</p>
      {!!ready.length && <label className="flex min-h-11 items-center gap-3 font-medium">
        <input type="checkbox" checked={selected.length === ready.length} onChange={e => select(e.target.checked ? ready : [])} />
        Select all ready invoices
      </label>}
      <ul className="divide-y border-y">{preview.rows.map(({ line, payer, reference, issue, intake, next }) =>
        <li key={line} className="py-3">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1" disabled={!!issue} checked={selected.includes(line)}
              onChange={e => select(e.target.checked ? [...selected, line] : selected.filter(n => n !== line))} />
            <span className="min-w-0 space-y-1 break-words">
              <span className="block font-semibold">Line {line} · {payer || "Missing payer"} · {reference || "Missing reference"}</span>
              {issue && <span className="block text-destructive-strong">{issue}</span>}
              {intake && <>
                <span className="block">{formatMoney(intake.cashDueMinor / 100, intake.currency)} · Due {intake.dueDate} · {intake.blocker.replaceAll("_", " ")}</span>
                {intake.initialRefusal && <span className="block font-medium">Refused {formatMoney(intake.initialRefusal.amountMinor / 100, intake.currency)} · {intake.initialRefusal.reference}</span>}
                {intake.payerEvidence && <span className="block">Payer evidence · {intake.payerEvidence}</span>}
                <span className="block">Contact {intake.initialContact ? intake.initialContact.status + " · " + intake.initialContact.reference : "unchecked"}</span>
                {next && <span className="block font-medium">Next · {next}</span>}
              </>}
            </span>
          </label>
        </li>)}</ul>
      <p>{selected.length} selected {Array.from(totals, ([code, amount]) => " · " + code + " " + (amount / 100).toFixed(2)).join("")}</p>
      <p>Confirm the selected balances and sources. Existing invoices stay unchanged. No emails will be sent.</p>
      <Button type="button" size="lg" disabled={!selected.length} onClick={submit}>Import selected invoices</Button>
    </>}
    {busy && <p role="status">Processing invoices…</p>}
  </fieldset>;
}
