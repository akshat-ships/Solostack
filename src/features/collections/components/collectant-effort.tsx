"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EffortInput, EffortRecord } from "../collectant-performance";

export function EffortForm({ initial, action }: {
  initial: EffortRecord; action: (data: EffortInput & { version: number }) => Promise<EffortRecord | null>;
}) {
  const [report, setReport] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (key: string) => data.get(key) === "" ? null : Number(data.get(key));
    const input = { freelancer: read("freelancer"), operator: read("operator"), manual: read("manual") };
    if (!report.version && Object.values(input).every(v => v === null)) return setStatus("Enter at least one known total.");
    setBusy(true);
    setStatus("");
    try {
      const result = await action({ ...input, version: report.version });
      if (!result) throw new Error();
      setReport(result);
      setStatus("Report saved. Performance uses the latest totals.");
    } catch { setStatus("Save unconfirmed. Reload to check the latest totals before retrying."); }
    finally { setBusy(false); }
  }
  return <form className="rounded-2xl border bg-card p-4 text-sm sm:p-6" onSubmit={save} onChange={() => setStatus("")}>
    <fieldset disabled={busy} className="space-y-4">
      <legend className="text-lg font-semibold">Collection effort</legend>
      <p>{report.start} through {report.end} IST · First delivery through day 14</p>
      <p>Include all collection work for this invoice during these dates. Record your own time once if you handled both roles. Leave unknown totals blank. Enter zero only when confirmed.</p>
      <div key={report.version} className="grid gap-4 sm:grid-cols-3">
        {(["freelancer", "operator", "manual"] as const).map((key, index) => <label key={key} className="space-y-2">
          <span className="block font-medium">{["Freelancer minutes", "Operator minutes", "Manual contacts outside Stackivo"][index]}</span>
          <Input className="h-11" type="number" inputMode="numeric" min={0} max={key === "manual" ? 10000 : 21600}
            name={key} defaultValue={report[key] ?? ""} />
        </label>)}
      </div>
      <Button type="submit" variant="outline" size="lg">{busy ? "Saving…" : report.version ? "Replace totals" : "Save totals"}</Button>
      {status && <p role="status">{status}</p>}
    </fieldset>
  </form>;
}
