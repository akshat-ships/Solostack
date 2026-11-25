"use server";

/**
 * Track 4.3 — load the daily money brief for the active workspace. Each
 * source is read independently so one failing (say, compliance) never hides
 * the rest of the brief.
 */

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { log } from "@/lib/logger";
import { getCurrentOrgRole, isReadOnlyRole } from "@/features/organizations/server-context";
import { loadCollections } from "@/features/collections/server";
import { runHealthCheck } from "@/features/compliance/check/server";
import { upcomingGstReturns } from "@/features/compliance/rules/gst-returns";
import { readPaymentSchedules } from "./money-reads";
import { buildMoneyBrief, type BriefInput, type MoneyBrief } from "./money-brief";

export async function getMoneyBriefAction(): Promise<{ ok: true; data: MoneyBrief & { readOnly: boolean } } | { ok: false; error: string }> {
  try {
    const [collections, schedules, health, role] = await Promise.allSettled([
      loadCollections(),
      readPaymentSchedules(),
      runHealthCheck(),
      getCurrentOrgRole(),
    ]);
    if (collections.status !== "fulfilled") return { ok: false, error: "Couldn't load your brief right now." };
    const { today, open, history } = collections.value;

    const byId = new Map(open.map((o) => [o.id, o]));
    const db = asOrgClient(await getServerSupabase());
    const { data: claimRows } = await db
      .from("payment_claims")
      .select("id, invoice_id, amount, reference")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(5);
    const claims: BriefInput["claims"] = ((claimRows as Array<{ id: string; invoice_id: string; amount: number; reference: string | null }> | null) ?? [])
      .filter((c) => byId.has(c.invoice_id))
      .map((c) => {
        const inv = byId.get(c.invoice_id)!;
        return { claimId: c.id, invoiceId: c.invoice_id, invoiceNumber: inv.invoiceNumber, client: inv.clientName, amount: Number(c.amount), currency: inv.currency, reference: c.reference };
      });

    const milestones: BriefInput["milestones"] = [];
    if (schedules.status === "fulfilled" && "schedules" in schedules.value) {
      for (const s of schedules.value.schedules) {
        for (const p of s.payments) {
          if (p.state !== "ready_to_invoice") continue;
          milestones.push({ milestoneId: p.milestoneId, label: p.label, amount: p.amountBeforeGst, currency: s.currency, proposalTitle: s.proposal, proposalId: s.proposalId, client: s.client ?? "Client" });
        }
      }
    }

    let compliance: BriefInput["compliance"] = null;
    if (health.status === "fulfilled") {
      const h = health.value;
      const registered = h.seller?.gst_registered ?? false;
      const frequency = h.seller?.gst_filing_frequency ?? null;
      compliance = {
        gstRegistered: registered,
        filingFrequencySet: Boolean(frequency),
        returns: registered && frequency ? upcomingGstReturns({ asOf: h.today, frequency, stateCode: h.seller?.state_code ?? null, count: 4 }) : [],
        tdsCertificatesPending: h.tdsCertificatesPending,
        tdsAwaitingAmount: h.tdsAwaitingAmount,
        invoicesWithErrors: h.invoicesWithErrors.length,
        creditNoteCutoff: h.creditNoteCutoff,
      };
    } else {
      log.warn("ivo.brief.compliance_failed", { error: String(health.reason).slice(0, 200) });
    }

    const brief = buildMoneyBrief({ today, open, history, claims, milestones, compliance });
    return { ok: true, data: { ...brief, readOnly: role.status === "fulfilled" ? isReadOnlyRole(role.value) : true } };
  } catch (err) {
    log.warn("ivo.brief.failed", { error: err instanceof Error ? err.message : "unknown" });
    return { ok: false, error: "Couldn't load your brief right now." };
  }
}
