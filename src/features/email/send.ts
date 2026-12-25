import "server-only";
import { resolveWhiteLabel } from "@/features/white-label/server";
import { stripEmailAttribution } from "@/features/white-label/plan";

/**
 * High-level email send orchestrator.
 *
 * Wraps `sendBrevoEmail` with:
 *   - delivery_logs lifecycle (queued -> sent | failed)
 *   - graceful degradation when Brevo is not configured (logs as
 *     `failed` with reason, returns a typed result so callers can
 *     decide whether to surface a UI error)
 *   - safe attachment handling (PDF buffers)
 */

import { Buffer } from "node:buffer";
import { requireServerEnv } from "@/config/env";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { log } from "@/lib/logger";
import { emailSendLimit } from "@/lib/rate-limit";
import type {
  DeliveryKind,
  DeliveryLogRow,
  DeliveryStatus,
} from "@/lib/supabase/types";
import { EmailTransportError, isEmailConfigured, type BrevoAttachment } from "./client";
import { sendEmail } from "./service";
import { getEmailSender, type EmailSenderType } from "./senders";
import { getSuppression } from "./suppressions";

export interface DeliveryDispatchInput {
  userId: string;
  kind: DeliveryKind;
  entityType:
    | "invoice"
    | "contract"
    | "welcome_document"
    | "client"
    | "portal"
    | "questionnaire"
    | "meeting"
    | "system";
  senderType: EmailSenderType;
  /** The name people see, when it isn't the sender's usual one. */
  fromName?: string;
  entityId?: string | null;
  to: { email: string; name?: string };
  cc?: Array<{ email: string; name?: string }>;
  replyTo?: { email: string; name?: string };
  subject: string;
  html: string;
  text?: string;
  attachments?: BrevoAttachment[];
  metadata?: Record<string, unknown>;
  tags?: string[];
  /**
   * Stable key identifying this *logical* send. Callers should derive it
   * from the entity + a version tag (e.g. `invoice:${id}:v1`) so an
   * accidental re-submission of the same server action does NOT produce
   * a duplicate email. Two inserts with the same key hit a unique index
   * on `delivery_logs.idempotency_key` and the second send is skipped.
   */
  idempotencyKey?: string | null;
}

/**
 * Which deliveries may leave from a freelancer's own Gmail address.
 *
 * Restricted on purpose to the documents a client expects *from them*.
 * Account, auth, and system mail must keep coming from Stackivo's domain —
 * a password reset arriving from the user's own inbox would be both
 * confusing and a phishing-shaped signal.
 */
const GMAIL_SEND_AS_ENTITIES: ReadonlySet<DeliveryDispatchInput["entityType"]> =
  new Set(["invoice", "contract", "welcome_document"]);

export type DeliveryDispatchResult =
  | {
      ok: true;
      logId: string;
      providerMessageId: string;
    }
  | {
      ok: false;
      logId: string | null;
      error: string;
    };

export async function dispatchDelivery(
  input: DeliveryDispatchInput,
): Promise<DeliveryDispatchResult> {
  // ---- Gate 1: idempotency --------------------------------------------
  // If an idempotency key was passed and a row with that key already
  // exists, surface the existing log and exit. The original attempt's
  // terminal status (sent / failed / suppressed) is the source of truth.
  if (input.idempotencyKey) {
    const existing = await findLogByIdempotencyKey(input.idempotencyKey);
    if (existing) {
      if (existing.status === "sent" || existing.status === "delivered") {
        return {
          ok: true,
          logId: existing.id,
          providerMessageId: existing.provider_message_id ?? "",
        };
      }
      return {
        ok: false,
        logId: existing.id,
        error:
          existing.error ??
          `Previous attempt ended in status=${existing.status}.`,
      };
    }
  }

  // ---- Gate 2: per-user rate limit ------------------------------------
  // Defends Brevo reputation against a hijacked account spamming every
  // client in the tenant's directory.
  const rate = await emailSendLimit(`email:${input.userId}`);
  if (!rate.ok) {
    const logId = await insertDeliveryLog(input, "failed", rate.message);
    return { ok: false, logId, error: rate.message };
  }

  // ---- Gate 3: suppression check --------------------------------------
  // Hard bounces / complaints / unsubscribes globally block that address.
  const suppression = await getSuppression(input.to.email);
  if (suppression) {
    const reason = `Address suppressed (${suppression.reason}).`;
    const logId = await insertDeliveryLog(input, "suppressed", reason);
    return { ok: false, logId, error: reason };
  }

  // ---- Gate 4: provider configured ------------------------------------
  if (!isEmailConfigured()) {
    const logId = await insertDeliveryLog(
      input,
      "failed",
      "Email provider not configured.",
    );
    return {
      ok: false,
      logId,
      error: "Email provider not configured.",
    };
  }

  // ---- Gate 5: live-mode kill switch ---------------------------------
  // In preview / staging / test environments this short-circuits BEFORE
  // the provider is invoked so reputation never gets touched. The log
  // row still exists so devs can verify the payload.
  const env = requireServerEnv();
  if (!env.emailLiveMode) {
    const logId = await insertDeliveryLog(input, "failed", "dry_run");
    return { ok: false, logId, error: "dry_run" };
  }

  // Create the queued row now that every pre-flight gate has passed.
  const logId = await insertDeliveryLog(input, "queued");

  // The idempotency guard *is* the log row: findLogByIdempotencyKey() reads it
  // back on the next attempt. If the row didn't persist, a retry or the next
  // cron tick has nothing to find and will send again — so a caller that asked
  // for idempotency gets an error rather than a silent duplicate. Callers that
  // didn't ask for it still send; the failure is already logged.
  if (input.idempotencyKey && !logId) {
    return {
      ok: false,
      logId: null,
      error:
        "Could not record this delivery, so sending was stopped to avoid a duplicate. Try again shortly.",
    };
  }

  // Track 3: Business white-label — client-facing mail carries the
  // freelancer's name and no Stackivo attribution.
  const brand = await whiteLabelEmailBrand(input);
  const content = brand.whiteLabel ? stripEmailAttribution(input.html, input.text) : { html: input.html, text: input.text };

  try {
    const result = await sendEmail({
      fromName: input.fromName ?? brand.fromName,
      type: input.senderType,
      asUserId: GMAIL_SEND_AS_ENTITIES.has(input.entityType)
        ? input.userId
        : null,
      to: input.to,
      cc: input.cc,
      replyTo: input.replyTo,
      subject: input.subject,
      html: content.html,
      text: content.text,
      attachments: input.attachments,
      tags: input.tags ?? [input.kind],
      headers: {
        ...(input.entityId
          ? { "X-Stackivo-Entity": `${input.entityType}:${input.entityId}` }
          : {}),
      },
    });
    await markDeliveryStatus(logId, {
      status: "sent",
      sent_at: new Date().toISOString(),
      // Record the transport that actually carried the message, so the
      // ledger doesn't claim Brevo for a mail that went out via Gmail.
      provider: result.provider,
      provider_message_id: result.messageId || null,
    });
    return { ok: true, logId: logId ?? "", providerMessageId: result.messageId };
  } catch (err) {
    const message =
      err instanceof EmailTransportError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Unknown email error.";
    await markDeliveryStatus(logId, {
      status: "failed",
      error: message,
    });
    return { ok: false, logId, error: message };
  }
}

/** Mail a freelancer's client receives (not notifications to the freelancer). */
const CLIENT_FACING_KINDS: ReadonlySet<DeliveryDispatchInput["kind"]> = new Set([
  "invoice_sent",
  "invoice_reminder",
  "invoice_paid",
  "contract_sent",
  "proposal_sent",
  "welcome_document_sent",
  "portal_invite",
  "portal_digest",
  "portal_update",
  "portal_meeting",
  "portal_file",
  "questionnaire_sent",
  "meeting_reminder",
  "review_request",
  "payment_claim_rejected",
]);

async function whiteLabelEmailBrand(input: DeliveryDispatchInput): Promise<{ whiteLabel: boolean; fromName: string | null }> {
  if (input.entityType === "system" || !CLIENT_FACING_KINDS.has(input.kind)) return { whiteLabel: false, fromName: null };
  if (!(await resolveWhiteLabel(input.userId))) return { whiteLabel: false, fromName: null };
  const { data } = await getAdminSupabase()
    .from("user_profiles")
    .select("business_name, legal_name, full_name")
    .eq("id", input.userId)
    .maybeSingle();
  const p = data as { business_name?: string | null; legal_name?: string | null; full_name?: string | null } | null;
  return { whiteLabel: true, fromName: p?.business_name || p?.legal_name || p?.full_name || null };
}

async function insertDeliveryLog(
  input: DeliveryDispatchInput,
  status: DeliveryStatus,
  error?: string,
): Promise<string | null> {
  const admin = getAdminSupabase();
  const now = new Date().toISOString();
  const { data, error: dbError } = await admin
    .from("delivery_logs")
    .insert({
      user_id: input.userId,
      kind: input.kind,
      channel: "email",
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      to_email: input.to.email,
      subject: input.subject,
      status,
      provider: "brevo",
      error: error ?? null,
      idempotency_key: input.idempotencyKey ?? null,
      // When the row is a terminal pre-flight failure (failed /
      // suppressed) there's no later `markDeliveryStatus` call — stamp
      // `sent_at` now so "time of attempt" is always populated.
      sent_at:
        status === "failed" || status === "suppressed" ? now : null,
      metadata: {
        ...(input.metadata ?? {}),
        senderType: input.senderType,
        sender: getEmailSender(input.senderType),
      } as never,
    } as never)
    .select("id")
    .single();
  if (dbError || !data) {
    // This used to return null silently, which is how a too-narrow CHECK
    // constraint on `kind` cost us every welcome-document, portal, and
    // questionnaire log row while the emails kept sending. A lost row is
    // never routine: it takes the audit trail, the Brevo webhook's join
    // target (delivered / opened / bounced), and the idempotency guard with
    // it. Make it loud.
    log.error("email.delivery_log.insert_failed", {
      userId: input.userId,
      kind: input.kind,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      hasIdempotencyKey: Boolean(input.idempotencyKey),
      error: dbError?.message ?? "no row returned",
    });
    return null;
  }
  return (data as { id: string }).id;
}

/**
 * Look up a prior delivery attempt by its idempotency key. Returns the
 * minimum state the idempotency gate needs to decide: terminal status,
 * log id, provider message id, and error (if any).
 */
async function findLogByIdempotencyKey(key: string): Promise<{
  id: string;
  status: DeliveryStatus;
  provider_message_id: string | null;
  error: string | null;
} | null> {
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("delivery_logs")
    .select("id, status, provider_message_id, error")
    .eq("idempotency_key", key)
    .maybeSingle();
  if (error || !data) return null;
  return data as {
    id: string;
    status: DeliveryStatus;
    provider_message_id: string | null;
    error: string | null;
  };
}

async function markDeliveryStatus(
  logId: string | null,
  patch: Partial<
    Pick<
      DeliveryLogRow,
      | "status"
      | "error"
      | "sent_at"
      | "delivered_at"
      | "opened_at"
      | "bounced_at"
      | "provider"
      | "provider_message_id"
    >
  >,
): Promise<void> {
  if (!logId) return;
  const admin = getAdminSupabase();
  await admin
    .from("delivery_logs")
    .update(patch as never)
    .eq("id", logId);
}

export type { BrevoAttachment };

/**
 * Helper for callers that already have a Buffer or a base-64 string.
 */
export function pdfAttachment(
  fileName: string,
  content: Buffer,
): BrevoAttachment {
  return { name: fileName, content };
}
