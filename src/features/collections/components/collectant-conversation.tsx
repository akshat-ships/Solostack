"use client";

import { istDateOf } from "@/features/compliance/msme/claim";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { historyEntries, historyLabels, suggestHistory, type HistoryRow } from "../collectant-conversation";
import { nextCollectantTask, parseMinor, transitionCollectant, type CollectantCase, type WorkflowCommand } from "../collectant-workflow";
import { Field } from "./collectant-case-actions";

export function ConversationReview({ current, today, record }: {
  current: CollectantCase; today: string; record: (command: WorkflowCommand) => void;
}) {
  const pending = current.pendingMail?.[0];
  const [linked, setLinked] = useState(false);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [error, setError] = useState("");
  const [review, setReview] = useState<{ command: WorkflowCommand; title: string; attempts: number } | null>(null);
  function change(index: number, patch: Partial<HistoryRow>) {
    setRows(rows.map((r, i) => i === index ? { ...r, ...patch } : r));
    setReview(null);
    setError("");
  }
  function preview() {
    setError("");
    try {
      if (!rows.length) {
        const hints = suggestHistory(text);
        setRows(pending ? hints.map(r => ({ ...r, on: istDateOf(pending.receivedAt),
          choice: r.choice === "reminder" ? "" : r.choice })) : hints);
        return;
      }
      const kept = rows.filter(r => r.choice !== "skip");
      if (!kept.length || kept.some(r => !r.choice)) throw new Error("Choose a meaning or skip each line. Keep at least one entry.");
      const parsed = historyEntries.safeParse(kept.map(r => ({
        quote: r.quote, on: r.on, kind: r.choice,
        ...(["promise", "refusal"].includes(r.choice) ? { amountMinor: parseMinor(r.amount) } : {}),
        ...(r.choice === "promise" ? { date: r.date } : {}),
      })));
      if (!parsed.success) throw new Error(parsed.error.issues.find(issue => !issue.path.length)?.message ??
        "Check the dates and remove contact details, links and payment identifiers.");
      const command = { type: "history", expectedRevision: current.revision, reference: "Reviewed excerpts", entries: parsed.data,
        ...(pending ? { mailKey: pending.key } : {}),
        ...(pending?.delivery && linked ? { replyTo: pending.delivery } : {}) } as const;
      const next = transitionCollectant(current, command, today);
      setReview({ command, title: nextCollectantTask(next, today).title, attempts: next.policy.attempts });
    } catch (e) { setError(e instanceof Error ? e.message : "Check the excerpts."); }
  }
  return <details open={!!pending} className="rounded-lg border px-4 text-sm">
    <summary className="cursor-pointer py-4 font-semibold">{pending ? "Review incoming email · " + current.pendingMail!.length + " pending" : "Bring in an earlier conversation"}</summary>
    <div className="space-y-4 pb-4">
      {pending ? <>
        <p>Received {new Date(pending.receivedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST.
          Check the original sender and invoice in Gmail. Paste only the redacted fictional excerpt for this message.
          For an unrelated or automated message, enter a short reason and choose historical context.</p>
        {pending.delivery ? <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={linked} onChange={e => { setLinked(e.target.checked); setReview(null); }} />
          I verified this is a payer reply to email #{pending.delivery}. Count it as a linked reply.
        </label> : <p>No direct delivery match. Review the message separately.</p>}
      </> : <p>Paste fictional messages for {current.intake.reference}, oldest first. Use one line per message. Remove names, contact details and payment identifiers. Suggestions run locally.</p>}
      <Field id="thread" label="Messages">
        <Textarea id="thread" rows={5} maxLength={12000} value={text}
          placeholder={pending ? "Payer: We are awaiting approval." : "2026-01-05 Me: Following up on the invoice.\n2026-01-06 Payer: We are awaiting approval."}
          onChange={e => { setText(e.target.value); setLinked(false); setRows([]); setError(""); setReview(null); }} />
      </Field>
      {!!rows.length && !pending && <p>Check each suggestion. Count only reminders missing from case history. Use context for past promises. Claims leave the balance unchanged. Skip any lines you want to exclude.</p>}
      {rows.map((r, i) => <fieldset key={i} className="grid min-w-0 gap-4 border-t py-3 sm:grid-cols-2">
        <legend className="break-words py-2 font-medium">{i + 1} · {r.quote}</legend>
        <Field id={"kind-" + i} label="Meaning">
          <select id={"kind-" + i} className="h-11 w-full rounded-sm border border-input bg-background px-2 text-base focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
            value={r.choice} onChange={e => change(i, { choice: e.target.value as HistoryRow["choice"], amount: "", date: "" })}>
            <option value="">Choose a meaning</option>
            <option value="skip">Skip this line</option>
            {Object.entries(historyLabels).filter(([k]) => !pending || k !== "reminder").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {r.choice !== "skip" && <Field id={"on-" + i} label="Message date">
          <Input id={"on-" + i} type="date" readOnly={!!pending} className="h-11" max={today} value={r.on} onChange={e => change(i, { on: e.target.value })} />
        </Field>}
        {(r.choice === "refusal" || r.choice === "promise") && <Field id={"money-" + i} label={"Amount in " + current.intake.currency}>
          <Input id={"money-" + i} className="h-11" inputMode="decimal" value={r.amount} onChange={e => change(i, { amount: e.target.value })} />
        </Field>}
        {r.choice === "promise" && <Field id={"date-" + i} label="Confirmed payment date">
          <Input id={"date-" + i} className="h-11" type="date" min={today} value={r.date} onChange={e => change(i, { date: e.target.value })} />
        </Field>}
      </fieldset>)}
      {error && <p role="alert" className="text-destructive-strong">{error}</p>}
      {review ? <div className="space-y-3 border-t pt-3">
        <p role="status">Next · {review.title} · {review.attempts} total contact attempts</p>
        <p>Saving updates the case and clears previous approvals. No email will be sent.</p>
        <Button size="lg" type="button" onClick={() => record(review.command)}>Confirm and save conversation</Button>
      </div> : <Button size="lg" variant="outline" type="button" disabled={!text.trim()} onClick={preview}>
        {rows.length ? "Preview case changes" : "Review messages"}
      </Button>}
    </div>
  </details>;
}
