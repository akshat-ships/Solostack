import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { formatMoney } from "@/lib/format";
import { loadPilotInvoice, loadPilotOutcome } from "@/features/collections/pilot-server";
import { loadCollectionCaseDecision, loadCollectionReviewHistory } from "@/features/collections/case-server";
import { PilotEnrolForm, PilotEvidenceForm, PilotReviewForm } from "@/features/collections/components/pilot-forms";
import { PilotOutcomeCard } from "@/features/collections/components/pilot-outcome-card";
import { PilotEvidencePreview } from "@/features/collections/components/pilot-evidence-preview";
import { collectionEvidencePreviewOrganization } from "@/features/collections/evidence-preview-server";
import { ACTION_LABELS, BLOCKER_LABELS, EVENT_LABELS } from "@/features/collections/pilot-copy";
import type { ActionKind, Blocker } from "@/features/collections/case-policy";

export const metadata = { title: "Collection case" };
export const dynamic = "force-dynamic";

export default async function CollectionCasePage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invoiceId)) notFound();
  const invoice = await loadPilotInvoice(invoiceId);
  if (!invoice) notFound();
  const detail = await loadCollectionCaseDecision(invoiceId);
  const [receipts, outcome] = detail ? await Promise.all([loadCollectionReviewHistory(invoiceId), loadPilotOutcome(invoiceId)]) : [[], null] as const;
  const previewOrg = detail && detail.decision.kind !== "closed" ? await collectionEvidencePreviewOrganization() : null;
  const reviewed = detail?.reviewItem ? receipts.find((r) => r.item_key === detail.reviewItem!.key && r.case_revision === detail.revision) : undefined;
  const count = detail?.events.length ?? 0;
  const waitLabels = { paused: "Collection review is paused", not_due: "Invoice is not due yet", promise_pending: "Waiting for the agreed payment date", cooldown: "Waiting between contact attempts" };

  return <div className="space-y-6">
    <PageHeader title={`Collection case · ${invoice.invoice_number}`} description="Supervised review only. No client contact is sent from this page." actions={<Button asChild size="lg" variant="outline"><Link href="/dashboard/collections/pilot">Back to pilot</Link></Button>} />
    <Card><CardContent className="space-y-4 p-4 sm:p-6"><div className="flex flex-wrap items-center gap-2"><Badge variant="info">{detail ? "Enrolled" : "Not enrolled"}</Badge><Badge variant="secondary">Invoice: {invoice.status.replaceAll("_", " ")}</Badge></div><div className="grid gap-4 sm:grid-cols-3"><div><p className="text-sm text-muted-foreground">Outstanding cash</p><p className="font-mono text-xl font-medium tabular-nums">{formatMoney(invoice.settlement.payableNow, invoice.currency)}</p></div><div><p className="text-sm text-muted-foreground">Cash recorded</p><p className="font-mono text-xl font-medium tabular-nums">{formatMoney(invoice.settlement.cashReceived, invoice.currency)}</p></div><div><p className="text-sm text-muted-foreground">Due date</p><p className="font-medium">{invoice.due_date}</p></div></div><Button asChild size="lg" variant="outline"><Link href={`/dashboard/invoices/${invoiceId}`}>View original invoice</Link></Button></CardContent></Card>
    {!detail ? <Card><CardContent className="space-y-4 p-4 sm:p-6"><h2 className="text-lg font-semibold">Start supervised tracking</h2><p className="text-sm text-muted-foreground">Enrol this invoice to track payment blockers and evidence. Existing reminders will not be paused or changed.</p>{invoice.eligible ? <PilotEnrolForm invoiceId={invoiceId} /> : <p className="text-sm text-muted-foreground">This invoice is not eligible for enrolment.</p>}</CardContent></Card> : <>
      <Card><CardContent className="space-y-4 p-4 sm:p-6"><h2 className="text-lg font-semibold">Next intervention</h2><div className="space-y-2"><p className="text-sm text-muted-foreground">Current blocker: <span className="text-foreground">{BLOCKER_LABELS[detail.state.blocker]}</span></p>{detail.state.promise && <p className="text-sm text-muted-foreground">Recorded promise: {formatMoney(detail.state.promise.amount, invoice.currency)} by {detail.state.promise.date}. This is not a verified payment.</p>}
        {detail.decision.kind === "closed" ? <p className="font-medium">Case closed: {detail.decision.reason === "settled" ? "invoice settled in ledger" : "invoice cancelled"}.</p> : detail.decision.kind === "wait" ? <p className="font-medium">{waitLabels[detail.decision.reason]}{detail.decision.reviewOn ? ` · Review ${detail.decision.reviewOn}` : ""}</p> : <><p className="font-medium">{ACTION_LABELS[detail.decision.action]}</p><Badge variant="secondary">{detail.decision.kind === "review" ? "Internal review" : "Proposed communication"}</Badge><p className="text-sm text-muted-foreground">Accepting only records that you reviewed this recommendation. It does not execute it or mark the case as paid.</p></>}
      </div>{detail.reviewItem && (reviewed ? <p className="text-sm font-medium">{reviewed.disposition === "declined" ? "Declined" : "Accepted for manual review"} · No action executed</p> : <PilotReviewForm key={detail.reviewItem.key} invoiceId={invoiceId} itemKey={detail.reviewItem.key} />)}</CardContent></Card>
      {outcome && <PilotOutcomeCard outcome={outcome} />}
      {previewOrg && detail.snapshot.organizationId === previewOrg && <PilotEvidencePreview key={`${invoiceId}-${detail.revision}`} invoiceId={invoiceId} revision={detail.revision} />}
      <div className="grid gap-6 lg:grid-cols-2">
        {detail.decision.kind !== "closed" && <Card><CardContent className="space-y-4 p-4 sm:p-6"><div><h2 className="text-lg font-semibold">Record new evidence</h2><p className="text-sm text-muted-foreground">Log a verified fact or a manually completed action. Confirm payments through the normal invoice workflow.</p></div><PilotEvidenceForm key={detail.revision} invoiceId={invoiceId} revision={detail.revision} paused={detail.state.paused} /></CardContent></Card>}
        <Card><CardContent className="space-y-4 p-4 sm:p-6"><div><h2 className="text-lg font-semibold">Case timeline</h2><p className="text-sm text-muted-foreground">Showing the latest {Math.min(count, 50)} of {count} recorded events.</p></div><ol className="space-y-4 border-l border-primary/30 pl-4">{detail.events.slice(-50).reverse().map((event) => <li key={event.id} className="space-y-1 break-words"><p className="text-sm font-medium">{EVENT_LABELS[event.kind] ?? "Evidence recorded"}</p><p className="text-xs text-muted-foreground">{event.occurred_on} · Revision {event.revision}</p>{event.blocker && <p className="text-sm">{BLOCKER_LABELS[event.blocker as Blocker]}</p>}{event.action && <p className="text-sm">{ACTION_LABELS[event.action as ActionKind]}</p>}{event.promise_amount !== null && <p className="text-sm">{formatMoney(event.promise_amount, invoice.currency)} by {event.promise_date}</p>}<p className="text-sm text-muted-foreground whitespace-pre-wrap">{event.evidence_ref}</p></li>)}</ol></CardContent></Card>
      </div>
      <Card><CardContent className="space-y-4 p-4 sm:p-6"><h2 className="text-lg font-semibold">Review history</h2>{receipts.length ? <ul className="divide-y">{receipts.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{ACTION_LABELS[r.action as ActionKind] ?? "Recommendation reviewed"}</p><p className="text-sm text-muted-foreground">{r.review_day} · Revision {r.case_revision} · {r.disposition === "declined" ? "Declined" : "Accepted for manual review"}</p></div><Badge variant="secondary">{detail.reviewItem?.key === r.item_key ? "Current review" : "Past review"}</Badge></li>)}</ul> : <p className="text-sm text-muted-foreground">No review recorded yet.</p>}</CardContent></Card>
    </>}
  </div>;
}
