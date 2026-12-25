import "server-only";
import crypto from "node:crypto";
import { env } from "@/config/env";
import { istDateOf } from "@/features/compliance/msme/claim";
import { dispatchDelivery } from "@/features/email/send";
import { log } from "@/lib/logger";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";
import { questions } from "./autopilot";
import { askIsoquant, isoquantReady } from "./isoquant";
import { readInvoiceIndex } from "./invoice-index";
import { readClients } from "./native-server";
import { readReply } from "./reply-reading";
import type { DealDb } from "./repository";
import { receive, runCase, type Tools } from "./run-case";
import type { RunKey } from "./run-store";

/** Off unless it is switched on for the whole site. Nothing is offered, sent or read before that. */
export const autopilotOn = () =>
  process.env.COLLECTANT_AUTOPILOT?.trim() === "on" &&
  isoquantReady() &&
  !!process.env.SUPPORT_INBOUND_SECRET?.trim();

const REPLY_DOMAIN = "stackivo.me";
const admin = () => getAdminSupabase() as unknown as DealDb;
const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const html = (text: string) =>
  `<div style="font-family:sans-serif;font-size:15px;line-height:1.6">${escape(text).replace(/\n/g, "<br>")}</div>`;

const links: Tools["links"] = (org, ids) => readClients(asOrgClient(getAdminSupabase()), org, ids);

const invoices: Tools["invoices"] = async (org) =>
  (await readInvoiceIndex(asOrgClient(getAdminSupabase()), org)).references;

function tools(today: string): Tools {
  return {
    today,
    links,
    invoices,
    read: async (text, lastSent) => {
      const reading = await readReply(
        (system, user) => askIsoquant(system, [{ type: "text", text: user }]),
        text,
        today,
        lastSent,
      );
      // The fixed rules miss too much on their own, so only their plainest answers count.
      return reading.by === "ai" || ["away", "stop", "refusal"].includes(reading.kinds[0])
        ? reading
        : null;
    },
    send: async ({ run, key, id, to, subject, text, planned }) => {
      const me = run.settings.creator;
      const sign = planned ? `${me}\nSent for ${me} by Collectant` : `Collectant, for ${me}`;
      const body = `${text}\n\n${sign}\nReply to this email and ${me} will see it. Reply “stop” and we won’t write again.`;
      const result = await dispatchDelivery({
        userId: key.actor_id,
        kind: "custom",
        entityType: "system",
        senderType: "connect",
        fromName: `Collectant, for ${run.settings.creator}`,
        to: { email: to },
        replyTo: { email: `collectant+${run.token}@${REPLY_DOMAIN}` },
        subject,
        html: html(body),
        text: body,
        idempotencyKey: id,
      });
      // "Queued" means another attempt got as far as the mail service, so it may have gone out.
      return result.ok || /status=queued/.test(result.error);
    },
    tell: async (key, ask, deal) => {
      const { data } = await getAdminSupabase().auth.admin.getUserById(key.actor_id);
      if (!data.user?.email) return;
      const url = `${env.appUrl}/dashboard/collectant#${deal.id}`;
      const text = `${questions[ask]}\n\nThis is about ${deal.name}, ${deal.payer}. Answer here and I’ll carry on:\n${url}`;
      await dispatchDelivery({
        userId: key.actor_id,
        kind: "custom",
        entityType: "system",
        senderType: "connect",
        fromName: "Collectant",
        to: { email: data.user.email },
        subject: `${deal.payer}: I need one thing from you`,
        html: html(text),
        text,
        idempotencyKey: `collectant-ask:${key.deal_id}:${ask}:${istDateOf()}`,
      });
    },
  };
}

/** Moves every case that is due today, a few at a time, and stops before the request runs out. */
export async function runDueCases(limit = 40, deadline = Date.now() + 45_000) {
  const today = istDateOf();
  const totals = { due: 0, sent: 0, failed: 0 };
  const { data, error } = await admin()
    .from("collectant_runs")
    .select("organization_id, actor_id, deal_id")
    .eq("state", "on")
    .lte("next_on", today)
    .order("next_on")
    .limit(limit);
  if (error || !data) return { ...totals, failed: 1 };
  for (const key of data) {
    if (Date.now() > deadline) break;
    totals.due++;
    try {
      if ((await runCase(admin(), key, tools(today))) === "sent") totals.sent++;
    } catch (error) {
      totals.failed++;
      log.warn("collectant.run_failed", { error: error instanceof Error ? error.message : "unknown" });
    }
  }
  return totals;
}

/** A client's reply. Saved first, so it is never lost, then acted on straight away. */
export async function takeReply(mail: { token: string; id: string; from: string; text: string }) {
  const { data } = await admin()
    .from("collectant_runs")
    .select("organization_id, actor_id, deal_id")
    .eq("token", mail.token)
    .limit(1);
  const key: RunKey | undefined = data?.[0];
  if (!key) return "unknown";
  const today = istDateOf();
  // Without a Message-ID, the same words on the same day count as the same email.
  const id =
    mail.id ||
    crypto
      .createHash("sha256")
      .update(today + mail.from + mail.text)
      .digest("hex");
  const saved = await receive(admin(), key, { ...mail, id: id.slice(0, 500) }, today);
  if (saved === "saved")
    await runCase(admin(), key, tools(today)).catch((error) =>
      log.warn("collectant.reply_failed", { error: error instanceof Error ? error.message : "unknown" }),
    );
  return saved;
}
