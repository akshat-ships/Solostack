import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Download, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { formatMoney } from "@/lib/format";
import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";
import { listClients } from "@/features/clients/server";
import { getClientDisplayName } from "@/features/clients/utils";
import { financialYearOf } from "@/features/compliance/rules";
import { parseFinancialYear } from "@/features/compliance/tds/ledger";
import { istDateOf } from "@/features/compliance/msme/claim";
import { invoiceNumbersFor, listBarter } from "@/features/compliance/barter/server";
import { BARTER_KINDS, BENEFIT_TDS, summarizeBarter } from "@/features/compliance/barter/summary";
import { BarterForm } from "@/features/compliance/barter/components/barter-form";
import { deleteBarterAction } from "@/features/compliance/barter/actions";
import { getCurrentOrganizationId, getCurrentOrgRole, isReadOnlyRole } from "@/features/organizations/server-context";

export const metadata = { title: "Barter log" };
export const dynamic = "force-dynamic";

export default async function BarterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(AUTH_LOGIN_ROUTE);

  const today = istDateOf();
  const sp = await searchParams;
  const { fy, start, end } = parseFinancialYear(typeof sp.fy === "string" ? sp.fy : undefined, today);
  const currentFy = financialYearOf(today);
  const years = [0, 1, 2].map((i) => {
    const y = Number(currentFy.slice(0, 4)) - i;
    return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  });

  const [entries, clients, role, orgId] = await Promise.all([
    listBarter({ start, end }),
    listClients({ limit: 300 }),
    getCurrentOrgRole(),
    getCurrentOrganizationId(),
  ]);
  const readOnly = isReadOnlyRole(role);
  const summary = summarizeBarter(entries, fy);
  const invoiceNumbers = await invoiceNumbersFor(entries.map((e) => e.invoiceId).filter((v): v is string => Boolean(v)));

  // GST invoices are only expected from a registered business (the org owner).
  const { data: org } = orgId
    ? await getAdminSupabase().from("organizations").select("owner_user_id").eq("id", orgId).maybeSingle()
    : { data: null };
  const ownerId = (org as { owner_user_id?: string } | null)?.owner_user_id;
  const { data: owner } = ownerId
    ? await getAdminSupabase().from("user_profiles").select("gst_registered").eq("id", ownerId).maybeSingle()
    : { data: null };
  const gstRegistered = Boolean((owner as { gst_registered?: boolean } | null)?.gst_registered);

  const inr = (n: number) => formatMoney(n, "INR");
  const clientOptions = clients.map((c) => ({ id: c.id, name: getClientDisplayName(c) }));

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/dashboard/compliance">
            <ArrowLeft className="h-4 w-4" /> Compliance
          </Link>
        </Button>
        <PageHeader
          title="Barter log"
          description={`Things you were paid in kind in FY ${fy}. Kept items are income; brands giving you over ₹20,000 a year must take care of 10% TDS.`}
          actions={
            <div className="flex gap-2">
              <Button asChild variant="outline" size="sm">
                <a href={`/api/compliance/barter?fy=${fy}`}>
                  <Download className="h-4 w-4" /> CSV
                </a>
              </Button>
              {!readOnly && <BarterForm clients={clientOptions} today={today} />}
            </div>
          }
        />
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Financial year">
        {years.map((y) => (
          <Button key={y} asChild size="sm" variant={y === fy ? "default" : "outline"}>
            <Link href={`/dashboard/compliance/barter?fy=${y}`}>FY {y}</Link>
          </Button>
        ))}
      </nav>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Income in kind (kept)" value={inr(summary.keptValue)} hint="Add this to your income for the year" />
        <Stat
          label="Brands over ₹20,000"
          value={`${summary.brands.filter((b) => b.overThreshold).length}`}
          hint="They should deduct or pay 10% TDS — check Form 26AS / AIS"
        />
        <Stat
          label={gstRegistered ? "Kept, no GST invoice" : "Returned"}
          value={gstRegistered ? `${summary.withoutInvoice}` : inr(summary.returnedValue)}
          hint={gstRegistered ? "Invoice the promotion at the item's fair value" : "Not income if you kept proof"}
        />
      </div>

      {summary.brands.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <div className="border-b px-4 py-3 text-micro font-semibold uppercase tracking-wider text-muted-foreground">By brand</div>
            <ul className="divide-y">
              {summary.brands.map((b) => (
                <li key={b.key} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[1fr_9rem_14rem] sm:items-center">
                  <div>
                    <p className="font-medium">{b.brandName}</p>
                    <p className="text-xs text-muted-foreground">{b.deals} deal{b.deals === 1 ? "" : "s"}</p>
                  </div>
                  <p className="tabular-nums sm:text-right">{inr(b.keptValue)}</p>
                  <p className={"text-xs sm:text-right " + (b.overThreshold ? "text-warning-strong" : "text-muted-foreground")}>
                    {b.overThreshold
                      ? `TDS of about ${inr(b.expectedTds)} expected${b.tdsRecorded > 0 ? ` · ${inr(b.tdsRecorded)} recorded` : ""}`
                      : "Under ₹20,000 — no TDS"}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="border-b px-4 py-3 text-micro font-semibold uppercase tracking-wider text-muted-foreground">Deals</div>
          {entries.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing logged for FY {fy}.</p>
          ) : (
            <ul className="divide-y">
              {entries.map((e) => (
                <li key={e.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {e.description} <span className="font-normal text-muted-foreground">· {e.brandName}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {e.receivedOn} · {BARTER_KINDS.find((k) => k.value === e.kind)?.label}
                      {e.deliverables ? ` · for ${e.deliverables}` : ""}
                      {e.kept ? "" : ` · returned${e.returnedOn ? ` ${e.returnedOn}` : ""}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums">{inr(e.fairValue)}</span>
                    {gstRegistered && e.kept && (
                      e.invoiceId ? (
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/dashboard/invoices/${e.invoiceId}`}>{invoiceNumbers.get(e.invoiceId) ?? "Invoice"}</Link>
                        </Button>
                      ) : !readOnly ? (
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/dashboard/invoices/new?barter=${e.id}`}>Raise GST invoice</Link>
                        </Button>
                      ) : (
                        <span className="text-xs text-warning-strong">No GST invoice</span>
                      )
                    )}
                    {!readOnly && (
                      <>
                        <BarterForm
                          clients={clientOptions}
                          today={today}
                          entry={e}
                          trigger={
                            <Button size="icon" variant="ghost" aria-label="Edit">
                              <Pencil className="h-4 w-4" />
                            </Button>
                          }
                        />
                        <form action={deleteBarterAction}>
                          <input type="hidden" name="id" value={e.id} />
                          <Button size="sm" variant="ghost" type="submit">Delete</Button>
                        </form>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Kept benefits are income at fair value. A business giving you over ₹{BENEFIT_TDS.thresholdPerYear.toLocaleString("en-IN")} in a
        year must ensure {BENEFIT_TDS.ratePct}% TDS ({BENEFIT_TDS.section}). If you&apos;re GST-registered, a product-for-promotion deal is a
        barter: invoice your promotional service at the product&apos;s open market value (CGST Rule 27). A guide, not tax advice — confirm with your CA.
      </p>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}
