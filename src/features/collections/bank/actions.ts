"use server";

/**
 * Bank statement import (Track 2.3).
 *
 * preview: parse the CSV and propose matches. Writes nothing.
 * record:  record the payments the user ticked, through the one ledger path
 *          (recordInvoicePayment, source "import"), issue receipts, and
 *          confirm any client payment report the credit matched.
 *
 * Every statement line has a key; migration 0113 makes (invoice, key)
 * unique, so re-importing an overlapping statement can't double-count.
 */

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { issueReceiptForPayment, recordInvoicePayment } from "@/features/invoices/record-payment";
import { sendInvoiceReceipt } from "@/features/invoices/receipt-email";
import { formatCurrencyAmount } from "@/lib/format";
import { loadMatchables } from "../server";
import { matchCredits, type Confidence } from "./match";
import { parseBankStatement } from "./parse";

// Server actions accept 1 MB bodies by default (next.config has no override);
// a few thousand statement lines fit well under this.
const MAX_BYTES = 950 * 1024;

export interface PreviewRow {
  key: string;
  date: string;
  amount: number;
  narration: string;
  reference: string | null;
  utr: string | null;
  status: "already_recorded" | "matched" | "unmatched";
  confidence: Confidence | null;
  why: string | null;
  claimId: string | null;
  allocations: Array<{ invoiceId: string; amount: number }>;
}
export interface InvoiceOption {
  id: string;
  label: string;
  payableNow: number;
  balance: number;
}
export type PreviewResult =
  | {
      ok: true;
      rows: PreviewRow[];
      options: InvoiceOption[];
      skippedDebits: number;
      unreadableRows: number;
      skippedForeign: number;
      columns: Record<string, string>;
    }
  | { ok: false; error: string };

async function requireWriter(): Promise<{ userId: string } | { error: string }> {
  const role = await getCurrentOrgRole();
  if (role !== "owner" && role !== "admin" && role !== "member") return { error: "You don't have permission to record payments here." };
  const {
    data: { user },
  } = await (await getServerSupabase()).auth.getUser();
  return user ? { userId: user.id } : { error: "Please sign in again." };
}

/** Statement keys and references already in the ledger (RLS: visible invoices only). */
async function alreadyRecorded(keys: string[], refs: string[]) {
  const db = asOrgClient(await getServerSupabase());
  const importedKeys = new Set<string>();
  const recordedRefs = new Set<string>();
  for (let i = 0; i < keys.length; i += 200) {
    const { data } = await db
      .from("invoice_payments")
      .select("metadata")
      .eq("source", "import")
      .in("metadata->>bankTxnKey", keys.slice(i, i + 200));
    for (const r of (data as Array<{ metadata: { bankTxnKey?: string } | null }> | null) ?? []) {
      if (r.metadata?.bankTxnKey) importedKeys.add(r.metadata.bankTxnKey);
    }
  }
  for (let i = 0; i < refs.length; i += 200) {
    const { data } = await db.from("invoice_payments").select("reference").in("reference", refs.slice(i, i + 200));
    for (const r of (data as Array<{ reference: string | null }> | null) ?? []) if (r.reference) recordedRefs.add(r.reference);
  }
  return { importedKeys, recordedRefs };
}

export async function previewStatementAction(_prev: PreviewResult | undefined, formData: FormData): Promise<PreviewResult> {
  const who = await requireWriter();
  if ("error" in who) return { ok: false, error: who.error };
  const file = formData.get("statement");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a CSV file." };
  if (file.size > MAX_BYTES) return { ok: false, error: "That file is too large (max about 1 MB). Export a shorter date range." };
  if (!/\.(csv|txt)$/i.test(file.name)) {
    return { ok: false, error: "Upload a CSV. If your bank gives Excel, open it and use Save as → CSV." };
  }
  const parsed = parseBankStatement(await file.text());
  if (!parsed.ok) return parsed;
  if (parsed.credits.length === 0) return { ok: false, error: "No money-in lines found in this statement." };

  const { invoices, claims, labels, skippedForeign } = await loadMatchables();
  const refs = [...new Set(parsed.credits.flatMap((c) => [c.utr, c.reference]).filter((x): x is string => Boolean(x && x.length >= 6)))];
  const { importedKeys, recordedRefs } = await alreadyRecorded(parsed.credits.map((c) => c.key), refs);
  const matches = matchCredits({ credits: parsed.credits, invoices, claims, importedKeys, recordedRefs });

  const rows: PreviewRow[] = matches.map((m) => ({
    ...m.credit,
    status: m.status,
    confidence: m.status === "matched" ? m.confidence : null,
    why: m.status === "matched" ? m.why : null,
    claimId: m.status === "matched" ? m.claimId : null,
    allocations: m.status === "matched" ? m.allocations : [],
  }));
  // Newest first, matched before unmatched within a day.
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const options: InvoiceOption[] = invoices
    .map((i) => {
      const l = labels.get(i.id)!;
      return { id: i.id, label: `${l.invoiceNumber} · ${l.clientName}`, payableNow: i.payableNow, balance: i.balance };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return { ok: true, rows, options, skippedDebits: parsed.skippedDebits, unreadableRows: parsed.unreadableRows, skippedForeign, columns: parsed.columns };
}

const recordSchema = z.object({
  sendReceipts: z.boolean(),
  items: z
    .array(
      z.object({
        key: z.string().regex(/^bk_[a-z0-9_]+$/).max(40),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        amount: z.number().positive().max(1e10),
        narration: z.string().max(300),
        reference: z.string().max(120).nullable(),
        utr: z.string().max(40).nullable(),
        claimId: z.string().uuid().nullable(),
        allocations: z.array(z.object({ invoiceId: z.string().uuid(), amount: z.number().positive().max(1e10) })).min(1).max(3),
      }),
    )
    .min(1)
    .max(300),
});

export type RecordResult =
  | { ok: true; recorded: number; invoicesPaid: number; total: number; problems: string[] }
  | { ok: false; error: string };

export async function recordStatementPaymentsAction(payload: unknown): Promise<RecordResult> {
  const who = await requireWriter();
  if ("error" in who) return { ok: false, error: who.error };
  const parsed = recordSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input — reload the statement and try again." };
  const { items, sendReceipts } = parsed.data;

  // Only invoices the caller can see and that are still open (RLS).
  const { invoices, labels, claims } = await loadMatchables();
  const visible = new Map(invoices.map((i) => [i.id, i]));
  const claimIds = new Set(claims.map((c) => c.claimId));
  const admin = getAdminSupabase();
  const problems: string[] = [];
  let recordedCount = 0;
  let invoicesPaid = 0;
  let total = 0;

  for (const item of items) {
    const sum = item.allocations.reduce((s, a) => s + a.amount, 0);
    const line = `${item.date} ${formatCurrencyAmount(item.amount, "INR")}`;
    if (sum > item.amount + 1) {
      problems.push(`${line}: split adds up to more than the credit.`);
      continue;
    }
    for (const a of item.allocations) {
      const inv = visible.get(a.invoiceId);
      const label = labels.get(a.invoiceId)?.invoiceNumber ?? "invoice";
      if (!inv) {
        problems.push(`${line}: ${label} is no longer open.`);
        continue;
      }
      const paidAt = new Date(`${item.date}T12:00:00+05:30`).toISOString();
      const reference = item.utr ?? item.reference ?? null;
      const res = await recordInvoicePayment({
        invoiceId: a.invoiceId,
        source: "import",
        method: /\bUPI\b/i.test(item.narration) ? "upi" : "bank",
        cashAmount: a.amount,
        // Infers the TDS a client deducted when they paid the net amount; a
        // gross payment leaves no room for TDS, so none is recorded.
        tds: "infer",
        paidAt,
        reference,
        notes: `Bank statement: ${item.narration}`.slice(0, 500),
        metadata: { bankTxnKey: item.key, via: "bank_statement" },
        paymentMethodUsed: "upi_manual",
        rejectOverpayment: true,
      });
      if (!res.ok) {
        problems.push(`${line} → ${label}: ${res.error}`);
        continue;
      }
      if (res.duplicate) {
        problems.push(`${line} → ${label}: already recorded, skipped.`);
        continue;
      }
      recordedCount += 1;
      total += a.amount;
      if (res.after.settled) invoicesPaid += 1;
      visible.set(a.invoiceId, { ...inv, balance: res.after.balance, payableNow: res.after.payableNow });

      if (item.claimId && claimIds.has(item.claimId)) {
        await admin
          .from("payment_claims")
          .update({ status: "confirmed", decided_at: new Date().toISOString(), decided_by: who.userId, ledger_id: res.ledgerId } as never)
          .eq("id", item.claimId)
          .eq("invoice_id", a.invoiceId)
          .eq("status", "pending");
      }
      try {
        const issued = await issueReceiptForPayment({
          invoice: res.invoice,
          ledgerId: res.ledgerId,
          paymentMethod: "upi_manual",
          cashAmount: a.amount,
          tdsAmount: res.tdsRecorded,
          paidAt,
          reference: reference ?? item.key,
        });
        if (sendReceipts && issued.payerEmail && issued.receiptNumber) {
          void sendInvoiceReceipt({ invoiceId: a.invoiceId, toEmail: issued.payerEmail, toName: issued.payerName });
        }
      } catch (err) {
        console.error("[bank-import] receipt failed", err);
        problems.push(`${label}: payment recorded, but the receipt failed — regenerate it from the invoice.`);
      }
      await admin.from("activity_events").insert({
        user_id: who.userId,
        kind: res.after.settled ? "invoice_paid" : "invoice_partially_paid",
        entity_type: "invoice",
        entity_id: a.invoiceId,
        title: `${formatCurrencyAmount(a.amount, "INR")} recorded from bank statement`,
        metadata: { via: "bank_statement", bankTxnKey: item.key, reference, tdsAmount: res.tdsRecorded },
      } as never);
    }
  }

  if (recordedCount > 0) {
    await admin.from("notifications").insert({
      user_id: who.userId,
      type: "invoice_paid",
      title: `${recordedCount} payment${recordedCount === 1 ? "" : "s"} recorded from your bank statement`,
      message: `${formatCurrencyAmount(total, "INR")} in total${invoicesPaid ? ` · ${invoicesPaid} invoice${invoicesPaid === 1 ? "" : "s"} now paid` : ""}.`,
    } as never);
  }
  revalidatePath("/dashboard/collectant/invoices");
  revalidatePath("/dashboard/invoices");
  return { ok: true, recorded: recordedCount, invoicesPaid, total: Math.round(total * 100) / 100, problems };
}
