import Link from "next/link";
import { getBusinessProfile } from "@/features/onboarding/server";
import { businessSetupTarget } from "@/features/products/destination";
import { redirect } from "next/navigation";
import { AlertTriangle, CalendarClock, CheckCircle2, Download, ExternalLink, FileCheck2, FileSpreadsheet, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { IvoContextActions } from "@/features/ai-workflows/components/ivo-context-actions";
import { formatMoney } from "@/lib/format";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";
import { runHealthCheck } from "@/features/compliance/check/server";
import { setGstFilingFrequencyAction } from "@/features/compliance/check/actions";
import { loadGstr1 } from "@/features/compliance/gstr1/server";
import { listBarter } from "@/features/compliance/barter/server";
import { summarizeBarter } from "@/features/compliance/barter/summary";
import { GstGauge } from "@/features/compliance/gst-gauge";
import { financialYearBounds } from "@/features/compliance/rules";
import {
  GST_REGISTRATION_THRESHOLDS,
  daysBetween,
  gstRegistrationThreshold,
  upcomingGstReturns,
} from "@/features/compliance/rules";

export const metadata = { title: "Compliance" };
export const dynamic = "force-dynamic";

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Recent return periods, newest first: "2026-11" months or "2026-27-Q3" quarters. */
function recentPeriods(today: string, quarterly: boolean): Array<{ key: string; label: string }> {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const out: Array<{ key: string; label: string }> = [];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (!quarterly) {
    for (let i = 0; i < 4; i += 1) {
      const d = new Date(Date.UTC(y, m - 1 - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      out.push({ key, label: `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` });
    }
    return out;
  }
  // FY quarter of a month: Apr–Jun = Q1 … Jan–Mar = Q4.
  let fy = m >= 4 ? y : y - 1;
  let q = m >= 4 ? Math.floor((m - 4) / 3) + 1 : 4;
  for (let i = 0; i < 3; i += 1) {
    out.push({ key: `${fy}-${String((fy + 1) % 100).padStart(2, "0")}-Q${q}`, label: `Q${q} FY ${fy}-${String((fy + 1) % 100).padStart(2, "0")}` });
    q -= 1;
    if (q === 0) {
      q = 4;
      fy -= 1;
    }
  }
  return out;
}

export default async function CompliancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await getBusinessProfile();
  if (!profile) redirect(AUTH_LOGIN_ROUTE);

  // A team member's personal tax profile is unrelated to the active business.
  const h = await runHealthCheck();
  if (!h.seller) throw new Error("Could not load this workspace’s business profile.");
  if (!h.seller.state_code) {
    const owner = profile.userId === h.seller.id;
    return (
      <div className="space-y-6">
        <PageHeader title="Compliance" description="Review GST, TDS and MSME details on your invoices." />
        <section className="max-w-2xl space-y-4 rounded-2xl border bg-card p-5 sm:p-8">
          <h2 className="font-display text-xl font-semibold">Before your first check</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            {owner
              ? "Confirm your state and GST registration status so the checks use the right business details."
              : "Ask the workspace owner to confirm the business state and GST registration status."}
          </p>
          {owner && (
            <Button asChild className="min-h-11">
              <Link href={profile.onboardingCompleted ? "/dashboard/settings/company" : businessSetupTarget("/dashboard/compliance")}>
                Add business details
              </Link>
            </Button>
          )}
        </section>
      </div>
    );
  }
  const sp = await searchParams;
  const inr = (n: number) => formatMoney(n, "INR");
  const gstRegistered = h.seller?.gst_registered ?? false;
  const frequency = h.seller?.gst_filing_frequency ?? null;
  const returns =
    gstRegistered && frequency
      ? upcomingGstReturns({ asOf: h.today, frequency, stateCode: h.seller?.state_code ?? null, count: 4 })
      : [];
  const threshold = gstRegistrationThreshold(h.seller?.state_code ?? null);
  const nearThreshold = !gstRegistered && h.turnover >= threshold * 0.75;
  const nearEInvoice = gstRegistered && h.turnover >= GST_REGISTRATION_THRESHOLDS.eInvoicing * 0.8;

  // GSTR-1: default to the period just finished (that's the one being filed now).
  const periods = recentPeriods(h.today, frequency === "quarterly");
  const requested = typeof sp.gstr1 === "string" ? sp.gstr1 : null;
  const selectedPeriod = periods.find((p) => p.key === requested)?.key ?? periods[1]?.key ?? periods[0].key;
  const gstr1 = gstRegistered ? await loadGstr1(selectedPeriod) : null;
  const barter = summarizeBarter(await listBarter(financialYearBounds(h.today)), h.financialYear);

  // Without a filing frequency we can't know the dates, so the heading doesn't guess.
  const dueThisWeek =
    gstRegistered && !frequency
      ? undefined
      : returns.filter((r) => r.dueDate >= h.today && daysBetween(h.today, r.dueDate) <= 7).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          dueThisWeek === 0
            ? "Nothing to file this week"
            : dueThisWeek === undefined
              ? "Tell us how you file GST"
              : `${dueThisWeek} thing${dueThisWeek === 1 ? "" : "s"} to file this week`
        }
        description={`GST, TDS and MSME checks across invoices issued in FY ${h.financialYear}. A guide, not a substitute for your CA.`}
      />

      {/* Track 4.4: Ivo with this page's context. */}
      <IvoContextActions
        title="Compliance with Ivo"
        description="Ivo reads the same checks as this page. Stackivo doesn't file returns — confirm anything material with your CA."
        actions={[
          {
            label: "What needs attention?",
            prompt: `Go through my compliance for FY ${h.financialYear}: GST return due dates, invoices failing GST checks, TDS certificates pending and MSME breaches. What should I do first this week?`,
          },
          ...(h.tdsCertificatesPending > 0
            ? [{
                label: "Ask clients for Form 16A",
                prompt: `${h.tdsCertificatesPending} TDS certificates (Form 16A) are pending. Tell me which clients owe them, and draft a short, polite email asking one of them for their Form 16A.`,
              }]
            : []),
          ...(h.invoicesWithErrors.length > 0
            ? [{
                label: "Fix GST errors",
                prompt: `${h.invoicesWithErrors.length} invoices fail GST document checks. Explain the issues in plain language and how to fix each kind.`,
              }]
            : []),
          {
            label: "Explain GSTR-1 & 3B",
            prompt: "In plain language, explain what GSTR-1 and GSTR-3B are, when mine are due, and what I should hand my CA from Stackivo.",
          },
        ]}
      />

      {/* Health summary */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          icon={h.invoicesWithErrors.length ? AlertTriangle : CheckCircle2}
          tone={h.invoicesWithErrors.length ? "warning" : "success"}
          label="Invoices to fix"
          value={`${h.invoicesWithErrors.length}`}
          hint={`${h.invoicesChecked} checked · ${h.invoicesWithWarnings} with minor warnings`}
        />
        <Stat
          icon={FileCheck2}
          tone={h.tdsCertificatesPending ? "warning" : "success"}
          label="Form 16A pending"
          value={`${h.tdsCertificatesPending}`}
          hint={h.tdsCertificatesPending ? `${inr(h.tdsAwaitingAmount)} of TDS credit unproven` : "Nothing outstanding"}
          href="/dashboard/invoices/tds"
        />
        <Stat
          icon={Scale}
          tone={h.msmeOverdue ? "warning" : "success"}
          label="Past MSME due date"
          value={`${h.msmeOverdue}`}
          hint={h.msmeOverdue ? "Interest is accruing — see each invoice" : "None overdue"}
        />
      </div>

      <div className={gstRegistered ? undefined : "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"}>
      {!gstRegistered && <GstGauge turnover={h.turnover} limit={threshold} />}
      {/* Deadlines */}
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Coming up</h2>
          </div>

          {h.creditNoteCutoff && (
            <Deadline
              date={h.creditNoteCutoff.date}
              today={h.today}
              title={`Last day to issue credit notes that reduce GST on FY ${h.creditNoteCutoff.forFy} invoices`}
              note="After this, discounts or cancellations on those invoices can't reduce your GST (CGST s. 34). Some sources read this date differently — confirm with your CA."
            />
          )}

          {gstRegistered && !frequency && (
            <form action={setGstFilingFrequencyAction} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">How do you file GST returns? We&apos;ll show your GSTR-1 and GSTR-3B dates.</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" name="frequency" value="monthly">Monthly</Button>
                <Button size="sm" variant="outline" name="frequency" value="quarterly">Quarterly (QRMP)</Button>
              </div>
            </form>
          )}

          {returns.map((r) => (
            <Deadline
              key={`${r.form}-${r.period}`}
              date={r.dueDate}
              today={h.today}
              title={`${r.form} for ${r.period}`}
              note={r.form === "GSTR-1" ? "Report your invoices and credit notes." : "Summary return and tax payment."}
            />
          ))}

          {gstRegistered && frequency && (
            <form action={setGstFilingFrequencyAction} className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Filing {frequency === "monthly" ? "monthly" : "quarterly (QRMP)"} —</span>
              <button className="underline" name="frequency" value={frequency === "monthly" ? "quarterly" : "monthly"}>
                switch to {frequency === "monthly" ? "quarterly" : "monthly"}
              </button>
              <span>· Dates are the standard ones; the government often extends them — check the GST portal.</span>
            </form>
          )}
          {!gstRegistered && !h.creditNoteCutoff && (
            <p className="text-sm text-muted-foreground">Nothing due. You&apos;re not GST-registered, so there are no GST returns to file.</p>
          )}
        </CardContent>
      </Card>
      </div>

      {/* Thresholds */}
      {(nearThreshold || nearEInvoice) && (
        <Card className="border-warning-subtle">
          <CardContent className="space-y-1 p-4 sm:p-6 text-sm">
            <p className="font-semibold">
              {nearThreshold ? "You're close to the GST registration limit" : "You're close to the e-invoicing limit"}
            </p>
            <p className="text-muted-foreground">
              {nearThreshold
                ? `Invoices in Stackivo this year add up to ${inr(h.turnover)}. Service providers must register for GST above ${inr(threshold)} of turnover in a year (counting all your income, not just Stackivo). Talk to your CA before you cross it.`
                : `Invoices in Stackivo this year add up to ${inr(h.turnover)}. Above ${inr(GST_REGISTRATION_THRESHOLDS.eInvoicing)} of aggregate turnover, B2B invoices need an e-invoice (IRN) from the GST portal, which Stackivo doesn't generate yet.`}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Barter log */}
      <Link href="/dashboard/compliance/barter" className="block">
        <Card className="transition-colors hover:bg-muted/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6">
            <div>
              <p className="text-sm font-semibold">Barter log</p>
              <p className="text-xs text-muted-foreground">
                {barter.deals === 0
                  ? "Paid in products, trips or services? Log them — kept items are taxable income."
                  : `${barter.deals} deal${barter.deals === 1 ? "" : "s"} this year · ${inr(barter.keptValue)} kept as income${
                      barter.brands.some((b) => b.overThreshold) ? " · TDS expected from some brands" : ""
                    }${gstRegistered && barter.withoutInvoice ? ` · ${barter.withoutInvoice} without a GST invoice` : ""}`}
              </p>
            </div>
            <span className="text-sm text-primary">Open →</span>
          </CardContent>
        </Card>
      </Link>

      {/* GSTR-1 export */}
      {gstRegistered && gstr1 && (
        <Card>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">GSTR-1 for {gstr1.label}</h2>
              </div>
              <Button asChild size="sm">
                <a href={`/api/compliance/gstr1?period=${selectedPeriod}`}>
                  <Download className="h-4 w-4" /> Download workbook
                </a>
              </Button>
            </div>
            <nav className="flex flex-wrap gap-2" aria-label="Return period">
              {periods.map((p) => (
                <Button key={p.key} asChild size="sm" variant={p.key === selectedPeriod ? "default" : "outline"}>
                  <Link href={`/dashboard/compliance?gstr1=${p.key}`} scroll={false}>{p.label}</Link>
                </Button>
              ))}
            </nav>
            {gstr1.summary.length === 0 ? (
              <p className="text-sm text-muted-foreground">No invoices or credit notes with GST in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="py-1.5 pr-4 font-medium">Table</th>
                      <th className="py-1.5 pr-4 text-right font-medium">Documents</th>
                      <th className="py-1.5 pr-4 text-right font-medium">Taxable value</th>
                      <th className="py-1.5 text-right font-medium">Tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {gstr1.summary.map((s) => (
                      <tr key={s.section}>
                        <td className="py-2 pr-4">{s.section}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{s.documents}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{inr(s.taxable)}</td>
                        <td className="py-2 text-right tabular-nums">{inr(s.tax)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {gstr1.warnings.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-warning-subtle bg-warning-subtle p-3">
                {gstr1.warnings.slice(0, 8).map((w) => (
                  <li key={w} className="text-xs text-warning-strong">{w}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              Sheets follow the GST offline tool&apos;s columns (b2b, b2cl, b2cs, cdnr, cdnur, exp, HSN B2B/B2C, docs). Give it to your
              CA or paste into the offline tool, and check the totals against these figures before filing.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Invoices to fix */}
      <Card>
        <CardContent className="p-0">
          <div className="border-b px-4 py-3 text-xs font-semibold text-muted-foreground">
            Invoices with GST problems
          </div>
          {h.invoicesWithErrors.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              No problems found on {h.invoicesChecked} invoice{h.invoicesChecked === 1 ? "" : "s"} this year.
            </p>
          ) : (
            <ul className="divide-y">
              {h.invoicesWithErrors.slice(0, 50).map((inv) => (
                <li key={inv.id}>
                  <Link href={`/dashboard/invoices/${inv.id}`} className="block px-4 py-3 hover:bg-muted/40">
                    <p className="text-sm font-medium">
                      {inv.number} <span className="font-normal text-muted-foreground">· {fmtDate(inv.issueDate)}</span>
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {inv.issues.filter((i) => i.severity === "error").map((i) => (
                        <li key={i.code} className="text-xs text-destructive">{i.message}</li>
                      ))}
                    </ul>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t px-4 py-3 text-xs text-muted-foreground">
            Sent invoices can&apos;t be edited. Fix the client or your profile for future invoices, or issue a credit note and a corrected invoice.
          </p>
        </CardContent>
      </Card>

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        Rules come with sources and are marked when sources disagree. File on the{" "}
        <a className="inline-flex items-center gap-0.5 underline" href="https://www.gst.gov.in/" target="_blank" rel="noreferrer">
          GST portal <ExternalLink className="h-3 w-3" />
        </a>
        .
      </p>
    </div>
  );
}

function Stat({
  icon: Icon,
  tone,
  label,
  value,
  hint,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: "success" | "warning";
  label: string;
  value: string;
  hint: string;
  href?: string;
}) {
  const body = (
    <Card className={href ? "transition-colors hover:bg-muted/40" : undefined}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-muted-foreground">{label}</p>
          <Icon className={"h-4 w-4 " + (tone === "success" ? "text-success" : "text-warning-strong")} />
        </div>
        <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function Deadline({ date, today, title, note }: { date: string; today: string; title: string; note: string }) {
  const days = daysBetween(today, date);
  const [day, month] = fmtDate(date).split(" ");
  return (
    <div className="flex items-start gap-4 border-t pt-4 first:border-0 first:pt-0">
      <time
        dateTime={date}
        className="grid size-14 shrink-0 place-content-center rounded-lg bg-crew-collectant-tint text-center font-bold leading-tight text-crew-collectant-ink"
      >
        <span className="text-lg">{day}</span>
        <span className="text-xs">{month}</span>
      </time>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      <p className={"shrink-0 text-sm " + (days <= 7 ? "font-semibold text-warning-strong" : "text-muted-foreground")}>
        {days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}
      </p>
    </div>
  );
}
