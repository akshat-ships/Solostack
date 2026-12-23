import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/format";
import { loadCollectionReviewQueue } from "@/features/collections/case-server";
import { collectionPilotOrganization, loadRecentPilotCases, loadPilotOverdue } from "@/features/collections/pilot-server";
import { ACTION_LABELS } from "@/features/collections/pilot-copy";

export const metadata = { title: "Collections pilot" };
export const dynamic = "force-dynamic";
const path = "/dashboard/collections/pilot";

export default async function CollectionPilotPage({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  if (!await collectionPilotOrganization()) notFound();
  const { after } = await searchParams;
  const cursor = typeof after === "string" && /^[0-9a-f-]{36}$/i.test(after) ? after : undefined;
  const [open, cases, queue] = await Promise.all([loadPilotOverdue(), loadRecentPilotCases(), loadCollectionReviewQueue(cursor)]);
  const byId = new Map(open.map((i) => [i.id, i]));
  const enrolled = new Set(cases.map((i) => i.id));
  const overdue = open.filter((i) => !enrolled.has(i.id)).slice(0, 20);

  return <div className="space-y-6">
    <PageHeader title="Collections pilot" description="Resolve payment blockers and track the next intervention, one invoice at a time." actions={<><Button asChild size="lg" variant="outline"><Link href={`${path}/outcomes`}>Pilot outcomes</Link></Button><Button asChild size="lg" variant="ghost"><Link href="/dashboard/collections">Back to collections</Link></Button></>} />
    <div className="rounded-2xl border border-border bg-card p-4 text-sm"><div className="flex flex-wrap items-center gap-2"><Badge variant="info">Supervised pilot</Badge><span className="font-medium">No automated client contact</span></div><p className="mt-2 text-muted-foreground">Recommendations are for manual review. Your existing invoice reminders remain unchanged. Recording evidence does not record a payment.</p></div>
    <Card><CardContent className="space-y-4 p-4 sm:p-6"><div><h2 className="text-lg font-semibold">Needs review</h2><p className="text-sm text-muted-foreground">Resolve internal blockers before considering outreach. Showing one page of cases.</p></div>
      {queue.items.length ? <ul className="divide-y">{queue.items.map((item) => <li key={item.key} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0 space-y-1"><p className="font-medium">{ACTION_LABELS[item.action]}</p><p className="text-sm text-muted-foreground">{byId.get(item.invoiceId)?.invoiceNumber ?? "Collection case"} · {item.kind === "internal_review" ? "Internal review" : "Proposed communication"}</p></div><div className="flex flex-wrap items-center gap-3"><span className="font-mono text-sm tabular-nums">{formatMoney(item.payableNow, item.currency)}</span><Button asChild size="lg" variant="outline"><Link href={`${path}/${item.invoiceId}`}>Review case</Link></Button></div></li>)}</ul> : <p className="text-sm text-muted-foreground">No unreviewed recommendations on this page.</p>}
      {queue.nextCursor && <Button asChild size="lg" variant="outline"><Link href={`${path}?after=${queue.nextCursor}`}>Next case page</Link></Button>}{cursor && <Button asChild size="lg" variant="ghost"><Link href={path}>First page</Link></Button>}
    </CardContent></Card>
    <div className="grid gap-6 lg:grid-cols-2">
      <Card><CardContent className="space-y-4 p-4 sm:p-6"><div><h2 className="text-lg font-semibold">Recent cases</h2><p className="text-sm text-muted-foreground">Open case history, including settled invoices.</p></div>{cases.length ? <ul className="divide-y">{cases.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="space-y-1"><p className="font-medium">{c.invoice_number}</p><p className="text-sm text-muted-foreground">Invoice: {c.status.replaceAll("_", " ")} · {c.revision} events</p></div><Button asChild size="lg" variant="outline"><Link href={`${path}/${c.id}`}>Open case</Link></Button></li>)}</ul> : <p className="text-sm text-muted-foreground">No invoices enrolled yet.</p>}</CardContent></Card>
      <Card><CardContent className="space-y-4 p-4 sm:p-6"><div><h2 className="text-lg font-semibold">Overdue invoices</h2><p className="text-sm text-muted-foreground">Choose an invoice to start or resume manual tracking. Oldest first.</p></div>{overdue.length ? <ul className="divide-y">{overdue.map((i) => <li key={i.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0 space-y-1"><p className="font-medium break-words">{i.clientName}</p><p className="text-sm text-muted-foreground">{i.invoiceNumber} · Due {i.dueDate}</p><p className="font-mono text-sm tabular-nums">{formatMoney(i.outstanding, i.currency)}</p></div><Button asChild size="lg" variant="outline"><Link href={`${path}/${i.id}`}>View invoice</Link></Button></li>)}</ul> : <p className="text-sm text-muted-foreground">No additional eligible overdue invoices shown.</p>}</CardContent></Card>
    </div>
  </div>;
}
