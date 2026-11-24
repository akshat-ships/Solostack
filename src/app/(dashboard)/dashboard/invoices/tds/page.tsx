import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { formatMoney } from "@/lib/format";
import { getServerSupabase } from "@/lib/supabase/server";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";
import { loadTdsLedger } from "@/features/compliance/tds/server";
import { financialYearOf } from "@/features/compliance/rules";

export const metadata = { title: "TDS ledger" };
export const dynamic = "force-dynamic";

function recentFinancialYears(current: string, count = 4): string[] {
  const start = Number(current.slice(0, 4));
  return Array.from({ length: count }, (_, i) => {
    const y = start - i;
    return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  });
}

export default async function TdsLedgerPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(AUTH_LOGIN_ROUTE);

  const sp = await searchParams;
  const fyParam = typeof sp.fy === "string" ? sp.fy : undefined;
  const { fy, rows, summary } = await loadTdsLedger(fyParam);
  const years = recentFinancialYears(financialYearOf(new Date().toISOString().slice(0, 10)));
  const inr = (n: number) => formatMoney(n, "INR");
  const fmtDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/dashboard/invoices">
            <ArrowLeft className="h-4 w-4" /> Invoices
          </Link>
        </Button>
        <PageHeader
          title="TDS ledger"
          description={`TDS your clients deducted on invoices issued in FY ${fy}. Match it against Form 26AS / AIS before you file.`}
          actions={
            <Button asChild variant="outline" size="sm">
              <a href={`/api/invoices/tds/export?fy=${fy}`}>
                <Download className="h-4 w-4" /> Export CSV
              </a>
            </Button>
          }
        />
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Financial year">
        {years.map((y) => (
          <Button key={y} asChild size="sm" variant={y === fy ? "default" : "outline"}>
            <Link href={`/dashboard/invoices/tds?fy=${y}`}>FY {y}</Link>
          </Button>
        ))}
      </nav>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="TDS deducted" value={inr(summary.deducted)} />
        <Stat label="Expected (est.)" value={inr(summary.expected)} />
        <Stat
          label="Form 16A pending"
          value={`${summary.certificatesPending}`}
          hint={summary.certificatesPending > 0 ? `${inr(summary.deductedAwaitingCertificate)} of credit unproven` : "All certificates in"}
        />
      </div>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            No TDS invoices in FY {fy}. Turn on “Client deducts TDS” on a client to start tracking.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <div className="border-b px-4 py-3 text-micro font-semibold uppercase tracking-wider text-muted-foreground">
                By client
              </div>
              <div className="divide-y">
                {summary.clients.map((c) => (
                  <div key={c.clientId ?? c.clientName} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[1fr_repeat(3,8rem)] sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.clientName}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.invoiceCount} invoice{c.invoiceCount === 1 ? "" : "s"}
                        {c.clientPan ? ` · PAN ${c.clientPan}` : ""}
                      </p>
                    </div>
                    <p className="tabular-nums sm:text-right">{inr(c.deducted)} <span className="text-xs text-muted-foreground sm:hidden">deducted</span></p>
                    <p className="tabular-nums text-muted-foreground sm:text-right">{inr(c.expected)} <span className="text-xs sm:hidden">expected</span></p>
                    <p className={"text-xs sm:text-right " + (c.certificatesPending > 0 ? "text-warning-strong" : "text-success")}>
                      {c.certificatesPending > 0 ? `${c.certificatesPending} Form 16A pending` : "Certificates in"}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <div className="border-b px-4 py-3 text-micro font-semibold uppercase tracking-wider text-muted-foreground">
                Invoices
              </div>
              <div className="divide-y">
                {rows.map((r) => (
                  <Link
                    key={r.id}
                    href={`/dashboard/invoices/${r.id}`}
                    className="grid gap-1 px-4 py-3 text-sm hover:bg-muted/40 sm:grid-cols-[1fr_repeat(3,8rem)] sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{r.invoiceNumber} · <span className="font-normal">{r.clientName}</span></p>
                      <p className="text-xs text-muted-foreground">
                        {fmtDate(r.issueDate)} · {r.section ?? "TDS"}{r.ratePct != null ? ` @ ${r.ratePct}%` : ""}
                      </p>
                    </div>
                    <p className="tabular-nums sm:text-right">{inr(r.deducted)}</p>
                    <p className="tabular-nums text-muted-foreground sm:text-right">{inr(r.expected)}</p>
                    <p className={"text-xs sm:text-right " + (r.certificateStatus === "received" ? "text-success" : r.deducted > 0 ? "text-warning-strong" : "text-muted-foreground")}>
                      {r.certificateStatus === "received" ? "16A received" : r.deducted > 0 ? "16A pending" : "Not paid yet"}
                    </p>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Rates and amounts are estimates under the Income-tax Act, 2025 (section 393; formerly 194J).
        Your client decides the deduction. Confirm with your CA before filing.
      </p>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}
