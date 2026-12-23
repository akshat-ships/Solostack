import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, FileUp, HandCoins } from "lucide-react";
import { CollectionStart } from "@/features/collections/collection-start";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { IvoContextActions } from "@/features/ai-workflows/components/ivo-context-actions";
import { IvoMoneyButton } from "@/features/ai-workflows/components/ivo-money-button";
import { formatMoney } from "@/lib/format";
import { getCurrentOrganizationId, getCurrentOrgRole, isReadOnlyRole } from "@/features/organizations/server-context";
import { LateBoard } from "@/features/collections/late-board";
import { loadCollections } from "@/features/collections/server";
import { collectionPilotOrganization } from "@/features/collections/pilot-server";
import { canAccessCollectantPreview, canAccessPilot } from "@/features/collections/pilot-access";
import {
  AGEING_BUCKETS,
  ageReceivables,
  chaseToday,
  clientPaymentLag,
  daysBetween,
  expectedCash,
} from "@/features/collections/ageing";

export const metadata = { title: "Collections" };
export const dynamic = "force-dynamic";

const BUCKET_TONE: Record<string, string> = {
  current: "bg-info",
  d1_30: "bg-warning",
  d31_60: "bg-warning-strong",
  d61_90: "bg-destructive",
  d90_plus: "bg-destructive-strong",
};

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function CollectionsPage() {
  const [{ today, open: invoices, history }, role, pilotOrg, orgId] = await Promise.all([loadCollections(), getCurrentOrgRole(), collectionPilotOrganization(), getCurrentOrganizationId()]);
  const readOnly = !role || isReadOnlyRole(role);
  const open = invoices.filter((invoice) => invoice.outstanding > 0);
  const ageing = ageReceivables(open, today);
  const lag = clientPaymentLag(history);
  const forecast = expectedCash(open, lag, today);
  const chase = chaseToday(open, today);
  const inr = ageing.find((a) => a.currency === "INR");
  const inrForecast = forecast.find((f) => f.currency === "INR");
  const overdueInr = inr ? inr.total - inr.buckets.current : 0;
  const others = ageing.filter((a) => a.currency !== "INR");

  // Who owes the most (INR), with their usual lateness.
  const byClient = new Map<string, { name: string; clientId: string | null; total: number; oldest: number; count: number }>();
  for (const i of open) {
    if (i.currency !== "INR" || i.outstanding <= 0) continue;
    const k = i.clientId ?? "none";
    const row = byClient.get(k) ?? { name: i.clientName, clientId: i.clientId, total: 0, oldest: -Infinity, count: 0 };
    row.total += i.outstanding;
    row.count += 1;
    row.oldest = Math.max(row.oldest, daysBetween(i.dueDate, today));
    byClient.set(k, row);
  }
  const topClients = [...byClient.values()].sort((a, b) => b.total - a.total).slice(0, 8);

  return (
    <div className="space-y-6">
      <PageHeader
        title={open.some((i) => i.dueDate < today) ? "What’s late, and for how long" : "Nothing is late"}
        description="These are invoices you sent from Stackivo. Turn reminders off for any that shouldn’t be chased."
        actions={
          readOnly || !open.length ? undefined : (
            <div className="flex flex-wrap gap-2">
            <Button asChild size="lg" variant="outline"><Link href="/dashboard/collectant">Open Collectant <ArrowRight /></Link></Button>
            <Button asChild size="lg">
              <Link href="/dashboard/collections/import">
                <FileUp className="size-4" />
                Match bank statement
              </Link>
            </Button>
            </div>
          )
        }
      />

      {!readOnly && canAccessPilot(orgId, role, process.env.STACKIVO_COLLECTANT_SERVER_ORG_IDS) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
          <div><p className="font-medium">Collectant cases</p><p className="text-sm text-muted-foreground">Shared test cases saved to this workspace. Fictional records only.</p></div>
          <Button asChild size="lg" variant="outline"><Link href="/dashboard/collections/cases">Open cases <ArrowRight /></Link></Button>
        </div>
      )}

      {!readOnly && canAccessCollectantPreview(orgId, role, process.env.STACKIVO_COLLECTANT_PREVIEW_ORG_IDS) && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4"><div><p className="font-medium">Collectant workflow preview</p><p className="text-sm text-muted-foreground">Explore three payment resolution paths with synthetic cases only.</p></div><Button asChild size="lg" variant="outline"><Link href="/dashboard/collections/collectant">Try Collectant <ArrowRight /></Link></Button></div>}

      {!readOnly && pilotOrg && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4"><div><p className="font-medium">Supervised collection pilot</p><p className="text-sm text-muted-foreground">Track payment blockers, evidence and manual reviews.</p></div><Button asChild size="lg" variant="outline"><Link href="/dashboard/collections/pilot">Open pilot</Link></Button></div>}

      {open.length > 0 && !readOnly ? (
        <IvoContextActions
          title="Collections with Ivo"
          description="Ivo reads the same numbers as this page. Shield buttons open an approval card — nothing sends until you approve."
          actions={[
            { label: "Who do I chase first?", prompt: "Look at my collections and tell me who to chase first today and why, with the amount and how late each is." },
            { label: "Draft reminder emails", prompt: "Draft short, polite payment reminder emails for my top 3 overdue invoices, one per client, ready to review." },
            { label: "Explain my cash forecast", prompt: "Explain my likely cash this week and this month, which clients drive it, and what's long overdue." },
          ]}
        />
      ) : null}

      {open.length === 0 ? (
        <CollectionStart readOnly={readOnly} hasHistory={history.length > 0} />
      ) : (
        <>
          <LateBoard invoices={open} today={today} readOnly={readOnly} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Outstanding" value={formatMoney(inr?.total ?? 0)} hint={`${open.filter((o) => o.currency === "INR").length} open invoices`} />
            <Stat label="Overdue" value={formatMoney(overdueInr)} hint={overdueInr > 0 ? "Past the due date" : "Nothing overdue"} tone={overdueInr > 0 ? "danger" : undefined} />
            <Stat label="Likely this week" value={formatMoney(inrForecast?.thisWeek ?? 0)} hint="Estimate from each client's payment habits" />
            <Stat label="Likely in 8–30 days" value={formatMoney(inrForecast?.thisMonth ?? 0)} hint={inrForecast?.stuck ? `${formatMoney(inrForecast.stuck)} is long overdue and won't come without a chase` : "Estimate"} />
          </div>

          {inr && (
            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Ageing</h2>
                  <span className="text-sm text-muted-foreground">Cash still payable, after expected TDS</span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                  {AGEING_BUCKETS.map((b) =>
                    inr.buckets[b.key] > 0 ? (
                      <div key={b.key} className={BUCKET_TONE[b.key]} style={{ width: `${(inr.buckets[b.key] / inr.total) * 100}%` }} title={`${b.label}: ${formatMoney(inr.buckets[b.key])}`} />
                    ) : null,
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {AGEING_BUCKETS.map((b) => (
                    <div key={b.key} className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className={`size-2 rounded-full ${BUCKET_TONE[b.key]}`} />
                        {b.label}
                      </div>
                      <div className="font-medium tabular-nums">{formatMoney(inr.buckets[b.key])}</div>
                      <div className="text-xs text-muted-foreground">{inr.counts[b.key]} invoice{inr.counts[b.key] === 1 ? "" : "s"}</div>
                    </div>
                  ))}
                </div>
                {others.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Also outstanding in other currencies: {others.map((o) => formatMoney(o.total, o.currency)).join(" · ")} (not converted, not in the totals above).
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center gap-2">
                  <HandCoins className="size-4 text-muted-foreground" />
                  <h2 className="font-semibold">Needs attention</h2>
                </div>
                {chase.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No follow-ups due today. Paused balances still count toward your total.</p>
                ) : (
                  <ul className="divide-y">
                    {chase.map((c) => (
                      <li key={c.invoice.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium">{c.invoice.clientName}</span>
                            <span className="text-xs text-muted-foreground">{c.invoice.invoiceNumber}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={c.reason.kind === "claim" ? "info" : c.reason.kind === "msme" ? "danger" : c.reason.kind === "due_today" ? "secondary" : "warning"}>
                              {c.reason.label}
                            </Badge>
                            {(c.invoice.remindersPaused || c.invoice.clientRemindersPaused) && (
                              <span className="text-xs text-muted-foreground">Reminders paused</span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-medium tabular-nums">{formatMoney(c.invoice.outstanding, c.invoice.currency)}</span>
                          {!readOnly && c.reason.kind !== "claim" ? (
                            <IvoMoneyButton
                              label="WhatsApp"
                              request={{ action: "invoice.whatsapp_reminder", entityId: c.invoice.id, params: {} }}
                            />
                          ) : null}
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/dashboard/invoices/${c.invoice.id}`}>
                              {c.reason.kind === "claim" ? "Check payment" : "View invoice"}
                              <ArrowRight className="ml-1 size-3" />
                            </Link>
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center gap-2">
                  <CalendarClock className="size-4 text-muted-foreground" />
                  <h2 className="font-semibold">Who owes the most</h2>
                </div>
                <ul className="divide-y">
                  {topClients.map((c) => {
                    const usual = c.clientId ? lag.get(c.clientId) : undefined;
                    return (
                      <li key={c.clientId ?? "none"} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          {c.clientId && role !== "accountant" ? (
                            <Link href={`/dashboard/clients/${c.clientId}`} className="truncate font-medium hover:underline">
                              {c.name}
                            </Link>
                          ) : (
                            <span className="font-medium">{c.name}</span>
                          )}
                          <div className="text-xs text-muted-foreground">
                            {c.count} invoice{c.count === 1 ? "" : "s"}
                            {c.oldest > 0 ? ` · oldest ${c.oldest} days overdue` : ""}
                            {usual !== undefined ? ` · usually pays ${usual > 0 ? `${usual} days late` : usual < 0 ? `${-usual} days early` : "on time"}` : ""}
                          </div>
                        </div>
                        <span className="shrink-0 font-medium tabular-nums">{formatMoney(c.total)}</span>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          </div>

          {open.some((o) => o.msmeDueDate && o.msmeDueDate < today) && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <AlertTriangle className="size-4 text-warning-strong" />
              Some invoices are past the MSME 45-day limit. The client owes interest at three times the RBI bank rate — the invoice page has the notice.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Forecast = due date + the client&apos;s usual lateness (from their last year of paid invoices; needs at least two). Updated {fmtDate(today)}.
          </p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: "danger" }) {
  return (
    <Card>
      <CardContent className="space-y-1 p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`text-2xl font-semibold tabular-nums ${tone === "danger" ? "text-destructive-strong" : ""}`}>{value}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}
