"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { collectionPilotOrganization, loadPilotInvoice } from "./pilot-server";
import { persistCollectionReview, recordCollectionEvidence } from "./case-server";

type Result = { ok: boolean; message: string };
const field = (form: FormData, name: string) => { const v = form.get(name); return typeof v === "string" ? v : ""; };
const uuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const refresh = (invoiceId: string) => { revalidatePath("/dashboard/collections/pilot"); revalidatePath(`/dashboard/collections/pilot/${invoiceId}`); };

export async function enrollPilotInvoice(_prev: Result | null, form: FormData): Promise<Result> {
  const invoiceId = field(form, "invoiceId");
  if (!await collectionPilotOrganization() || !uuid(invoiceId) || field(form, "confirm") !== "yes") return { ok: false, message: "Confirm that you want to enrol this invoice in manual review." };
  try {
    const invoice = await loadPilotInvoice(invoiceId);
    if (!invoice?.eligible) return { ok: false, message: "Only overdue invoices with a client and an outstanding cash balance can be enrolled." };
    const result = await recordCollectionEvidence({ invoiceId, eventId: randomUUID(), expectedRevision: 0, kind: "blocker_confirmed", blocker: "unknown", evidenceRef: "Operator enrolled this invoice in the supervised pilot." });
    if (!result.ok) return { ok: false, message: result.error };
    refresh(invoiceId);
    return { ok: true, message: "Case enrolled. No client communication was sent." };
  } catch { return { ok: false, message: "Could not enrol the invoice. Refresh and try again." }; }
}

export async function savePilotEvidence(_prev: Result | null, form: FormData): Promise<Result> {
  const invoiceId = field(form, "invoiceId");
  const rev = field(form, "revision");
  if (!await collectionPilotOrganization() || !uuid(invoiceId) || !/^\d+$/.test(rev) || Number(rev) < 1) return { ok: false, message: "Collection case unavailable. Refresh and try again." };
  const kind = field(form, "kind");
  const evidence = { invoiceId, eventId: randomUUID(), expectedRevision: Number(rev), kind, evidenceRef: field(form, "evidenceRef"), ...(kind === "blocker_confirmed" ? { blocker: field(form, "blocker") } : {}), ...(kind === "promise_confirmed" ? { amount: Number(field(form, "amount")), date: field(form, "date") } : {}), ...(kind === "contact_attempted" ? { action: field(form, "action") } : {}) };
  try {
    const result = await recordCollectionEvidence(evidence);
    if (!result.ok) return { ok: false, message: result.error };
    refresh(invoiceId);
    return { ok: true, message: "Evidence recorded. No client communication was sent." };
  } catch { return { ok: false, message: "Could not record evidence. Refresh and try again." }; }
}

export async function reviewPilotRecommendation(_prev: Result | null, form: FormData): Promise<Result> {
  const invoiceId = field(form, "invoiceId");
  const key = field(form, "key");
  const disposition = field(form, "disposition");
  if (!await collectionPilotOrganization() || !uuid(invoiceId) || !/^[0-9a-f]{64}$/.test(key) || (disposition !== "accepted_for_manual_review" && disposition !== "declined")) return { ok: false, message: "Collection review unavailable." };
  try {
    await persistCollectionReview(invoiceId, key, disposition);
    refresh(invoiceId);
    return { ok: true, message: "Review recorded. No action has been executed." };
  } catch { return { ok: false, message: "Could not record review. The recommendation may have changed; refresh and review again." }; }
}
