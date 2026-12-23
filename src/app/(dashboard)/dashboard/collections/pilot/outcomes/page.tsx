import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { formatMoney } from "@/lib/format";
import { collectionPilotOrganization } from "@/features/collections/pilot-server";
import { loadPilotCohortReport } from "@/features/collections/pilot-cohort-server";

export const metadata = { title: "Pilot outcomes" };
export const dynamic = "force-dynamic";

export default async function PilotOutcomesPage() {
  if (!await collectionPilotOrganization()) notFound();
  const result = await loadPilotCohortReport();
  return <div className="space-y-6">
    <PageHeader title="Pilot outcomes" description="Measure the retained prospective cohort, not just successful cases." actions={<Button asChild size="lg" variant="outline"><Link href="/dashboard/collections/pilot">Back to pilot</Link></Button>} />
    <div className="rounded-2xl border border-border bg-card p-4 text-sm space-y-2"><p className="font-medium">Observational results only</p><p className="text-muted-foreground">Figures use the original collectible cash at enrolment and subsequent ledger-recorded cash. They do not establish how much money Stackivo caused to be recovered. Deleted or unavailable cases remain in the retained denominator, and currencies are never combined.</p><p className="text-muted-foreground">Older cases without a prospective baseline are excluded; any cases deleted before cohort capture cannot be reconstructed.</p></div>
    {result.status === "too_large" ? <Card><CardContent className="p-6 space-y-2"><h2 className="text-lg font-semibold">Reporting capacity reached</h2><p className="text-sm text-muted-foreground">{result.totalCases} retained enrolments exceed the current 200-case reporting limit. No partial results or percentages are displayed.</p></CardContent></Card> : result.reports.length === 0 ? <Card><CardContent className="p-6 space-y-2"><h2 className="text-lg font-semibold">No measured enrolments yet</h2><p className="text-sm text-muted-foreground">New prospectively enrolled cases will appear here, even if their outcomes are unavailable.</p></CardContent></Card> : result.reports.map((report) => <Card key={report.currency}><CardContent className="space-y-4 p-4 sm:p-6">
      <div><h2 className="text-lg font-semibold">{report.currency} cohort</h2><p className="text-sm text-muted-foreground">{report.enrolledCases} retained enrolments · {report.measuredCases} measurable · {report.unavailableCases} unavailable</p></div>
      <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-sm text-muted-foreground">Original collectible cash</p><p className="font-mono text-xl font-medium tabular-nums">{formatMoney(report.initialCash, report.currency)}</p></div><div><p className="text-sm text-muted-foreground">Observed cash after enrolment</p><p className="font-mono text-xl font-medium tabular-nums">{report.observedCash === null ? "Unavailable" : formatMoney(report.observedCash, report.currency)}</p></div></div>
      <p className="text-sm text-muted-foreground">{report.detachedCases} removed cases · {report.cancelledCases} known cancelled cases. Observed cash includes measurable cases only.</p>
      <div className="divide-y border-t border-border">{report.windows.map((w) => <div key={w.days} className="space-y-3 py-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-medium">Within {w.days} days</h3><span className="text-sm text-muted-foreground">{w.measuredCases}/{w.matureCases} mature cases measured</span></div><dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div><dt className="text-xs text-muted-foreground">Mature denominator</dt><dd className="text-sm font-medium tabular-nums">{formatMoney(w.initialCash, report.currency)}</dd></div><div><dt className="text-xs text-muted-foreground">Observed cash</dt><dd className="text-sm font-medium tabular-nums">{w.observedCash === null ? "Unavailable" : formatMoney(w.observedCash, report.currency)}</dd></div><div><dt className="text-xs text-muted-foreground">Unavailable denominator</dt><dd className="text-sm font-medium tabular-nums">{formatMoney(w.unavailableInitialCash, report.currency)}</dd></div><div><dt className="text-xs text-muted-foreground">Observed cash share</dt><dd className="text-sm font-medium tabular-nums">{w.observedShare === null ? w.matureCases === 0 ? "Not mature" : "Incomplete" : `${(w.observedShare * 100).toFixed(1)}%`}</dd></div></dl></div>)}</div>
      <p className="text-xs text-muted-foreground">Percentages appear only when every mature case in that currency has an available outcome. Values may change after ledger reconciliation.</p>
    </CardContent></Card>)}
  </div>;
}
