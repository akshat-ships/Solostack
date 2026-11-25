"use server";

import { createHash } from "node:crypto";
import { z } from "zod";

import { log } from "@/lib/logger";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";
import { createTicketAction } from "@/features/support/ticket-actions";
import { saveAsTemplateAction } from "@/features/welcome-documents/actions";
import {
  approveInvoiceFromAiAction,
  applyQuestionnaireRefinementFromAiAction,
  approveWelcomeDocFromAiAction,
  createClientFromAiAction,
  createContractFromAiAction,
  createInvoiceFromAiAction,
  createMeetingFromAiAction,
  createProjectFromAiAction,
  createPortalFromAiAction,
  createProjectQuestionnaireDraftFromAiAction,
  createProjectPortalFromAiAction,
  createProposalFromAiAction,
  createTimeEntryFromAiAction,
  createWelcomeDocFromAiAction,
  convertAcceptedProposalToContractFromAiAction,
  convertAcceptedProposalToProjectFromAiAction,
  emailInvoiceFromAiAction,
  invoiceUnbilledTimeFromAiAction,
  invoiceWhatsappFromAiAction,
  markInvoicePaidFromAiAction,
  refineContractFromAiAction,
  refineInvoiceFromAiAction,
  refineWelcomeDocFromAiAction,
  remindInvoiceFromAiAction,
  remindOverdueInvoicesFromAiAction,
  sendContractFromAiAction,
  sendProposalFromAiAction,
  sendProjectQuestionnaireFromAiAction,
  sendWelcomeDocFromAiAction,
  contractWhatsappFromAiAction,
  welcomeDocWhatsappFromAiAction,
} from "./domain-operations";
import type { AiMissingField } from "./types";
import type { IvoToolResponseDescriptor } from "./conversation-types";
import { assertIvoToolPath, ivoToolApprovalState, ivoToolPolicy } from "./tool-registry";
import { questionnaireRevisionHash, questionnaireRevisionSchema } from "./questionnaire-refinement-core";
import {
  approveAndSendPreparedActionAction,
  resolveIvoPreparedActionAction,
  updateIvoPreparedActionDraft,
} from "./prepared-actions";
import { moneyActionRequestSchema } from "./money-action-types";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { ensureInvoicePublicToken } from "@/features/share/server";
import { confirmPaymentClaimAction, rejectPaymentClaimAction } from "@/features/invoices/payment-claims/actions";
import { logWhatsappReminderAction, setClientRemindersPausedAction, setInvoiceRemindersPausedAction } from "@/features/invoices/reminders/actions";
import { daysFromDue, whatsappLink, whatsappReminderText } from "@/features/invoices/reminders/engine";
import { raiseMilestoneInvoiceAction } from "@/features/proposals/schedule/actions";
import { issueCreditNoteAction } from "@/features/compliance/credit-notes/actions";
import { settlementFromSummary } from "@/features/invoices/settlement";
import { istDateOf } from "@/features/compliance/msme/claim";
import { formatCurrencyAmount } from "@/lib/format";
import { getInvoiceShareUrl } from "@/features/documents/urls";

type IvoCreateToolKey =
  | "client.create"
  | "project.create"
  | "portal.create_invite"
  | "time_entry.create"
  | "invoice.draft"
  | "invoice.unbilled_draft"
  | "contract.draft"
  | "proposal.create"
  | "questionnaire.draft"
  | "meeting.create"
  | "welcome_document.draft";

const toolInputSchema = z.object({
  conversationId: z.string().uuid(),
  runId: z.string().uuid().optional(),
  idempotencyKey: z.string().uuid(),
  fields: z.record(z.string().max(6000)).default({}),
  clientId: z.string().max(100).optional(),
  projectId: z.string().max(100).optional(),
  prompt: z.string().max(6000).optional(),
  confirm: z.boolean().default(false),
});
const rejectToolSchema = z.object({
  conversationId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
});
const statusToolInputSchema = z.object({
  conversationId: z.string().uuid(),
  runId: z.string().uuid().optional(),
  entityId: z.string().uuid(),
  /** Track 4.2 approval-card id (scopes idempotency to one approval). */
  approvalId: z.string().uuid().optional(),
});
const deliveryToolInputSchema = statusToolInputSchema.extend({
  requestId: z.string().uuid(),
  contextId: z.string().uuid().optional(),
});
const refinementToolInputSchema = deliveryToolInputSchema.extend({
  instruction: z.string().trim().min(2).max(2000),
  proposalHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
const explicitCreateToolInputSchema = z.object({
  conversationId: z.string().uuid(),
  runId: z.string().uuid().optional(),
  requestId: z.string().uuid(),
});
const preparedActionToolInputSchema = z.object({
  conversationId: z.string().uuid(),
  runId: z.string().uuid().optional(),
  requestId: z.string().uuid(),
  actionId: z.string().uuid(),
});
const preparedActionUpdateToolInputSchema = preparedActionToolInputSchema.extend({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(20).max(2500),
  expectedUpdatedAt: z.string().datetime(),
});

type ToolInput = z.input<typeof toolInputSchema>;
type ToolRuntimeError = { ok: false; error: string };
type ClientToolResult = Awaited<ReturnType<typeof createClientFromAiAction>>;
type ProjectToolResult = Awaited<ReturnType<typeof createProjectFromAiAction>>;
type PortalToolResult = Awaited<ReturnType<typeof createPortalFromAiAction>>;
type TimeEntryToolResult = Awaited<ReturnType<typeof createTimeEntryFromAiAction>>;
type MeetingToolResult = Awaited<ReturnType<typeof createMeetingFromAiAction>>;
type ToolResult = ClientToolResult | ProjectToolResult | PortalToolResult | TimeEntryToolResult | MeetingToolResult;
type DraftToolError = {
  ok: false;
  error: string;
  missing?: AiMissingField;
  clientChoices?: Array<{ id: string; name: string }>;
};

const sectionSchema = z.object({ heading: z.string(), body: z.string() });
const invoicePreviewSchema = z.object({
  id: z.string().uuid(),
  invoiceNumber: z.string(),
  clientName: z.string(),
  clientEmail: z.string().nullable(),
  clientPhone: z.string().nullable(),
  description: z.string(),
  quantity: z.number(),
  unitPrice: z.number(),
  originalSubtotal: z.number(),
  discount: z.number(),
  subtotal: z.number(),
  cgstAmount: z.number().optional(),
  sgstAmount: z.number().optional(),
  igstAmount: z.number().optional(),
  taxTotal: z.number(),
  taxMode: z.enum(["non_gst", "cgst_sgst", "igst"]).optional(),
  totalAmount: z.number(),
  currency: z.string(),
  dueDate: z.string(),
  status: z.string(),
  terms: z.string().nullable(),
  notes: z.string().nullable(),
  isExport: z.boolean().optional(),
});
const contractPreviewSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  kind: z.enum(["contract", "proposal"]),
  clientName: z.string(),
  clientEmail: z.string().nullable(),
  projectName: z.string().nullable(),
  valueAmount: z.number().nullable(),
  currency: z.string(),
  sections: z.array(sectionSchema),
  isInternational: z.boolean().optional(),
});
const welcomePreviewSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  intro: z.string().nullable(),
  sections: z.array(sectionSchema),
  clientName: z.string().nullable(),
  clientEmail: z.string().nullable(),
  clientPhone: z.string().nullable(),
  projectName: z.string().nullable(),
});
const unbilledInvoicePreviewSchema = z.object({
  id: z.string().uuid(),
  invoiceNumber: z.string(),
  clientName: z.string(),
  totalAmount: z.number(),
  currency: z.string(),
  hours: z.number(),
  lineCount: z.number().int().nonnegative(),
});
const proposalPreviewSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  clientName: z.string(),
  total: z.number(),
  currency: z.string(),
});
const questionnaireDraftPreviewSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  projectName: z.string(),
  clientName: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  questions: z.array(z.object({
    id: z.string(),
    type: z.string(),
    label: z.string(),
    required: z.boolean(),
    help: z.string().optional(),
    options: z.array(z.string()).optional(),
    max: z.number().optional(),
  })),
});
const meetingResultSchema = z.object({
  id: z.string().uuid(),
  publicToken: z.string().min(10),
  topic: z.string(),
  clientName: z.string(),
  durationMinutes: z.number().int().positive(),
});

type ContractDraftToolResult =
  | { ok: true; data: z.infer<typeof contractPreviewSchema>; message: string }
  | DraftToolError;
type WelcomeDraftToolResult =
  | { ok: true; data: z.infer<typeof welcomePreviewSchema>; message: string }
  | DraftToolError;
type InvoiceRefinementToolResult =
  | { ok: true; data: z.infer<typeof invoicePreviewSchema>; message: string }
  | DraftToolError;
type ContractRefinementToolResult = ContractDraftToolResult;
type WelcomeRefinementToolResult = WelcomeDraftToolResult;
type UnbilledInvoiceToolResult =
  | { ok: true; data: z.infer<typeof unbilledInvoicePreviewSchema>; message: string }
  | DraftToolError;
type InvoiceRefinementSuccess = Extract<InvoiceRefinementToolResult, { ok: true }>;
type ContractRefinementSuccess = Extract<ContractRefinementToolResult, { ok: true }>;
type WelcomeRefinementSuccess = Extract<WelcomeRefinementToolResult, { ok: true }>;

function confirmationResponse(requestId: string, title: string): IvoToolResponseDescriptor {
  return {
    kind: "confirmation",
    content: title,
    block: { type: "confirmation", requestId },
  };
}

function entityResponse(
  kind: "preview" | "result",
  content: string,
  block: IvoToolResponseDescriptor["block"],
): IvoToolResponseDescriptor {
  return { kind, content, block };
}

/** A completed outcome with no resumable card — delivery, publish, share prep. */
function outcomeResponse(content: string): IvoToolResponseDescriptor {
  return { kind: "result", content };
}

/**
 * Attaches the canonical response descriptor to a successful tool outcome.
 *
 * Only successes carry a descriptor: a failure is surfaced as an error string
 * and must never be persisted as an actionable conversation block. `describe`
 * runs after the mutation so it may reread canonical records for its copy.
 */
async function withResponse<T extends { ok: boolean }>(
  result: T,
  describe: () => IvoToolResponseDescriptor | Promise<IvoToolResponseDescriptor>,
): Promise<T & { response?: IvoToolResponseDescriptor }> {
  if (!result.ok) return result;
  return { ...result, response: await describe() };
}

const cachedClientSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  businessName: z.string(),
  email: z.string(),
  phone: z.string(),
});
const cachedProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
});
const cachedTimeEntrySchema = z.object({
  id: z.string(),
  description: z.string(),
  hours: z.number(),
  minutes: z.number(),
  billable: z.boolean(),
  hourlyRate: z.number(),
});

function inputHash(toolKey: IvoCreateToolKey, input: z.output<typeof toolInputSchema>) {
  const sortedFields = Object.fromEntries(
    Object.entries(input.fields).sort(([left], [right]) => left.localeCompare(right)),
  );
  return createHash("sha256")
    .update(JSON.stringify({
      toolKey,
      fields: sortedFields,
      clientId: input.clientId ?? "",
      projectId: input.projectId ?? "",
      prompt: input.prompt ?? "",
    }))
    .digest("hex");
}

async function requireOwnedContext(conversationId: string, runId?: string) {
  const supabase = await getServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: conversation } = await supabase
    .from("ivo_conversations")
    .select("id")
    .eq("id", conversationId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!conversation) return null;

  if (runId) {
    const { data: run } = await supabase
      .from("ivo_runs")
      .select("id")
      .eq("id", runId)
      .eq("user_id", user.id)
      .eq("conversation_id", conversationId)
      .maybeSingle();
    if (!run) return null;
  }
  return { supabase, userId: user.id };
}

async function runCreateTool<T extends ToolResult>(
  toolKey: IvoCreateToolKey,
  entityType: "client" | "project" | "portal" | "time_entry" | "meeting",
  rawInput: ToolInput,
  invoke: (input: z.output<typeof toolInputSchema>) => Promise<T>,
  readCached: (entityId: string, userId: string) => Promise<T | null>,
): Promise<T | ToolRuntimeError> {
  assertIvoToolPath(toolKey, "approved");
  const parsed = toolInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "The Ivo action request is invalid." };

  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false, error: "This Ivo action is no longer available." };
  const { supabase, userId } = context;
  const hash = inputHash(toolKey, parsed.data);

  const { data: existingRaw } = await supabase
    .from("ivo_action_attempts")
    .select("id, approval_state, status, input_summary, output_summary, entity_id")
    .eq("user_id", userId)
    .eq("idempotency_key", parsed.data.idempotencyKey)
    .maybeSingle();
  const existing = existingRaw as {
    id: string;
    approval_state: string;
    status: string;
    input_summary: Json;
    output_summary: Json;
    entity_id: string | null;
  } | null;
  const existingHash =
    existing?.input_summary && typeof existing.input_summary === "object" && !Array.isArray(existing.input_summary)
      ? String(existing.input_summary.inputHash ?? "")
      : "";

  if (existing && existingHash !== hash) {
    return { ok: false, error: "The action changed after it was previewed. Please review it again." };
  }

  if (parsed.data.confirm) {
    if (existing?.status === "succeeded") {
      const cached = existing.entity_id
        ? await readCached(existing.entity_id, userId)
        : null;
      return cached ?? { ok: false, error: "This action was already completed." };
    }
    if (!existing || existing.approval_state !== "required") {
      return { ok: false, error: "Review this action in Ivo before confirming it." };
    }
    if (existing.status !== "proposed") {
      return { ok: false, error: "This action is already being processed or cannot be retried." };
    }

    const { data: claimed } = await supabase
      .from("ivo_action_attempts")
      .update({ approval_state: "approved", status: "executing" } as never)
      .eq("id", existing.id)
      .eq("user_id", userId)
      .eq("status", "proposed")
      .select("id")
      .maybeSingle();
    if (!claimed) return { ok: false, error: "This action is already being processed." };

    try {
      const result = await invoke(parsed.data);
      if (result.ok) {
        await supabase
          .from("ivo_action_attempts")
          .update({
            status: "succeeded",
            output_summary: { completed: true },
            entity_type: entityType,
            entity_id: result.data.id,
          } as never)
          .eq("id", existing.id)
          .eq("user_id", userId);
      } else {
        await supabase
          .from("ivo_action_attempts")
          .update({ status: "failed", error_code: "TOOL_REJECTED" } as never)
          .eq("id", existing.id)
          .eq("user_id", userId);
      }
      return result;
    } catch (error) {
      await supabase
        .from("ivo_action_attempts")
        .update({ status: "failed", error_code: "TOOL_RUNTIME_ERROR" } as never)
        .eq("id", existing.id)
        .eq("user_id", userId);
      log.warn("ivo.tool.execution_failed", {
        toolKey,
        error: error instanceof Error ? error.message : "unknown",
        entity: { type: "ivo_action_attempt", id: existing.id },
      });
      return { ok: false, error: "Ivo couldn't complete that action." };
    }
  }

  const proposal = await invoke(parsed.data);
  if (!("needsConfirm" in proposal) || !proposal.needsConfirm) return proposal;

  const { error: insertError } = await supabase.from("ivo_action_attempts").insert({
    conversation_id: parsed.data.conversationId,
    run_id: parsed.data.runId ?? null,
    user_id: userId,
    tool_key: toolKey,
    idempotency_key: parsed.data.idempotencyKey,
    approval_state: "required",
    status: "proposed",
    input_summary: {
      inputHash: hash,
      fieldNames: Object.keys(parsed.data.fields).sort(),
      hasClient: Boolean(parsed.data.clientId),
      hasProject: Boolean(parsed.data.projectId),
    },
  } as never);
  if (insertError && insertError.code !== "23505") {
    log.warn("ivo.tool.proposal_save_failed", { toolKey, code: insertError.code });
    return { ok: false, error: "Ivo couldn't save this approval request." };
  }
  if (insertError?.code === "23505") {
    const { data: collisionRaw } = await supabase
      .from("ivo_action_attempts")
      .select("input_summary")
      .eq("user_id", userId)
      .eq("idempotency_key", parsed.data.idempotencyKey)
      .maybeSingle();
    const collision = collisionRaw as { input_summary?: Json } | null;
    const collisionHash =
      collision?.input_summary &&
      typeof collision.input_summary === "object" &&
      !Array.isArray(collision.input_summary)
        ? String(collision.input_summary.inputHash ?? "")
        : "";
    if (collisionHash !== hash) {
      return { ok: false, error: "This action request conflicts with an earlier preview." };
    }
  }
  return proposal;
}

async function runImmediateDraftTool<T extends { ok: true; data: unknown; message: string }>(
  toolKey: IvoCreateToolKey,
  entityType: "invoice" | "contract" | "proposal" | "questionnaire" | "welcome_document",
  rawInput: ToolInput,
  invoke: (input: z.output<typeof toolInputSchema>) => Promise<unknown>,
  normalize: (value: unknown) => T | DraftToolError,
  readCached: (entityId: string, userId: string) => Promise<T | null>,
): Promise<T | DraftToolError> {
  assertIvoToolPath(toolKey, "draft");
  const parsed = toolInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        "I couldn't set that draft up from the details I have. Try rephrasing in one line — for example: “Invoice Acme ₹25,000 for the landing page, due in 15 days.”",
    };
  }
  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false, error: "This Ivo draft action is no longer available." };
  const { supabase, userId } = context;
  const hash = inputHash(toolKey, parsed.data);

  const readAttempt = async () => {
    const { data } = await supabase
      .from("ivo_action_attempts")
      .select("id, status, input_summary, entity_id")
      .eq("user_id", userId)
      .eq("idempotency_key", parsed.data.idempotencyKey)
      .maybeSingle();
    return data as {
      id: string;
      status: string;
      input_summary: Json;
      entity_id: string | null;
    } | null;
  };
  const attemptHash = (attempt: Awaited<ReturnType<typeof readAttempt>>) =>
    attempt?.input_summary &&
    typeof attempt.input_summary === "object" &&
    !Array.isArray(attempt.input_summary)
      ? String(attempt.input_summary.inputHash ?? "")
      : "";

  let attempt = await readAttempt();
  if (attempt) {
    if (attemptHash(attempt) !== hash) {
      return { ok: false, error: "The draft request conflicts with an earlier action." };
    }
    if (attempt.status === "succeeded" && attempt.entity_id) {
      const cached = await readCached(attempt.entity_id, userId);
      return cached ?? { ok: false, error: "This draft was already created." };
    }
    return { ok: false, error: "This draft action is already being processed or was completed." };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("ivo_action_attempts")
    .insert({
      conversation_id: parsed.data.conversationId,
      run_id: parsed.data.runId ?? null,
      user_id: userId,
      tool_key: toolKey,
      idempotency_key: parsed.data.idempotencyKey,
      approval_state: ivoToolApprovalState(toolKey),
      status: "executing",
      input_summary: {
        inputHash: hash,
        policy: ivoToolPolicy(toolKey),
        fieldNames: Object.keys(parsed.data.fields).sort(),
        hasClient: Boolean(parsed.data.clientId),
        hasProject: Boolean(parsed.data.projectId),
      },
    } as never)
    .select("id")
    .maybeSingle();

  if (insertError?.code === "23505") {
    attempt = await readAttempt();
    if (!attempt || attemptHash(attempt) !== hash) {
      return { ok: false, error: "The draft request conflicts with an earlier action." };
    }
    if (attempt.status === "succeeded" && attempt.entity_id) {
      const cached = await readCached(attempt.entity_id, userId);
      return cached ?? { ok: false, error: "This draft was already created." };
    }
    return { ok: false, error: "This draft action is already being processed." };
  }
  if (insertError || !inserted) {
    log.warn("ivo.tool.draft_claim_failed", { toolKey, code: insertError?.code ?? "unknown" });
    return { ok: false, error: "Ivo couldn't safely start this draft." };
  }
  const attemptId = (inserted as { id: string }).id;

  try {
    const result = normalize(await invoke(parsed.data));
    if (result.ok) {
      const entityId = (result.data as { id?: unknown; preview?: { id?: unknown } }).preview?.id
        ?? (result.data as { id?: unknown }).id;
      if (typeof entityId !== "string") throw new Error("Draft entity id was not returned");
      await supabase
        .from("ivo_action_attempts")
        .update({
          status: "succeeded",
          output_summary: { completed: true },
          entity_type: entityType,
          entity_id: entityId,
        } as never)
        .eq("id", attemptId)
        .eq("user_id", userId);
    } else {
      if (result.missing) {
        await supabase
          .from("ivo_action_attempts")
          .delete()
          .eq("id", attemptId)
          .eq("user_id", userId);
      } else {
        await supabase
          .from("ivo_action_attempts")
          .update({ status: "failed", error_code: "TOOL_REJECTED" } as never)
          .eq("id", attemptId)
          .eq("user_id", userId);
      }
    }
    return result;
  } catch (error) {
    await supabase
      .from("ivo_action_attempts")
      .update({ status: "failed", error_code: "TOOL_RUNTIME_ERROR" } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    log.warn("ivo.tool.draft_execution_failed", {
      toolKey,
      error: error instanceof Error ? error.message : "unknown",
      entity: { type: "ivo_action_attempt", id: attemptId },
    });
    return { ok: false, error: "Ivo couldn't create that draft." };
  }
}

async function runRefinementTool<T extends { ok: true; data: unknown; message: string }>(
  toolKey: "invoice.refine" | "contract.refine" | "questionnaire.refine" | "welcome_document.refine",
  entityType: "invoice" | "contract" | "questionnaire" | "welcome_document",
  rawInput: z.input<typeof refinementToolInputSchema>,
  invoke: (entityId: string, instruction: string) => Promise<unknown>,
  normalize: (value: unknown) => T | DraftToolError,
  readCompleted: (entityId: string, userId: string) => Promise<T | null>,
): Promise<T | DraftToolError> {
  assertIvoToolPath(toolKey, "draft");
  const parsed = refinementToolInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "The Ivo refinement request is invalid." };
  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false, error: "This Ivo refinement is no longer available." };
  const { supabase, userId } = context;
  const attemptKey = `${toolKey}:${parsed.data.requestId}`;
  const hash = createHash("sha256")
    .update(JSON.stringify({
      toolKey,
      entityId: parsed.data.entityId,
      instruction: parsed.data.instruction,
      contextId: parsed.data.contextId ?? null,
      proposalHash: parsed.data.proposalHash ?? null,
    }))
    .digest("hex");

  const readAttempt = async () => {
    const { data } = await supabase
      .from("ivo_action_attempts")
      .select("id, status, input_summary, entity_id")
      .eq("user_id", userId)
      .eq("idempotency_key", attemptKey)
      .maybeSingle();
    return data as {
      id: string;
      status: string;
      input_summary: Json;
      entity_id: string | null;
    } | null;
  };
  const readHash = (attempt: Awaited<ReturnType<typeof readAttempt>>) =>
    attempt?.input_summary &&
    typeof attempt.input_summary === "object" &&
    !Array.isArray(attempt.input_summary)
      ? String(attempt.input_summary.inputHash ?? "")
      : "";

  let attempt = await readAttempt();
  if (attempt && readHash(attempt) !== hash) {
    return { ok: false, error: "This refinement conflicts with an earlier request." };
  }
  if (attempt?.status === "succeeded") {
    return (await readCompleted(parsed.data.entityId, userId))
      ?? { ok: false, error: "This refinement was already completed." };
  }
  if (attempt?.status === "executing") {
    return { ok: false, error: "This refinement is already being processed." };
  }

  let attemptId: string | null = null;
  if (attempt?.status === "failed") {
    const { data } = await supabase
      .from("ivo_action_attempts")
      .update({ status: "executing", error_code: null } as never)
      .eq("id", attempt.id)
      .eq("user_id", userId)
      .eq("status", "failed")
      .select("id")
      .maybeSingle();
    attemptId = (data as { id?: string } | null)?.id ?? null;
  } else if (!attempt) {
    const { data, error } = await supabase
      .from("ivo_action_attempts")
      .insert({
        conversation_id: parsed.data.conversationId,
        run_id: parsed.data.runId ?? null,
        user_id: userId,
        tool_key: toolKey,
        idempotency_key: attemptKey,
        approval_state: ivoToolApprovalState(toolKey),
        status: "executing",
        input_summary: {
          inputHash: hash,
          policy: ivoToolPolicy(toolKey),
          instructionLength: parsed.data.instruction.length,
        },
        entity_type: entityType,
        entity_id: parsed.data.entityId,
      } as never)
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") {
      attempt = await readAttempt();
      if (!attempt || readHash(attempt) !== hash) {
        return { ok: false, error: "This refinement conflicts with an earlier request." };
      }
      if (attempt.status === "succeeded") {
        return (await readCompleted(parsed.data.entityId, userId))
          ?? { ok: false, error: "This refinement was already completed." };
      }
      return { ok: false, error: "This refinement is already being processed." };
    }
    if (error) log.warn("ivo.tool.refinement_claim_failed", { toolKey, code: error.code });
    attemptId = (data as { id?: string } | null)?.id ?? null;
  }
  if (!attemptId) return { ok: false, error: "Ivo couldn't safely start this refinement." };

  try {
    const result = normalize(await invoke(parsed.data.entityId, parsed.data.instruction));
    await supabase
      .from("ivo_action_attempts")
      .update({
        status: result.ok ? "succeeded" : "failed",
        error_code: result.ok ? null : "REFINEMENT_REJECTED",
        output_summary: result.ok ? { completed: true } : {},
      } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    return result;
  } catch (error) {
    await supabase
      .from("ivo_action_attempts")
      .update({ status: "failed", error_code: "REFINEMENT_RUNTIME_ERROR" } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    log.warn("ivo.tool.refinement_failed", {
      toolKey,
      error: error instanceof Error ? error.message : "unknown",
      entity: { type: "ivo_action_attempt", id: attemptId },
    });
    return { ok: false, error: "Ivo couldn't refine that draft." };
  }
}

async function runExplicitCreationTool<T extends { ok: boolean; error?: string }>(
  toolKey: "support.forward" | "welcome_document.save_template",
  entityType: "support_ticket" | "welcome_document_template",
  rawInput: z.input<typeof explicitCreateToolInputSchema>,
  hashPayload: unknown,
  safeInputSummary: Record<string, Json | undefined>,
  invoke: () => Promise<T>,
  resultEntityId: (result: T) => string | null,
  readCompleted: (entityId: string, userId: string) => Promise<T | null>,
): Promise<T | ToolRuntimeError> {
  assertIvoToolPath(toolKey, "approved");
  const parsed = explicitCreateToolInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "The Ivo action request is invalid." };
  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false, error: "This Ivo action is no longer available." };
  const { supabase, userId } = context;
  const attemptKey = `${toolKey}:${parsed.data.requestId}`;
  const hash = createHash("sha256").update(JSON.stringify(hashPayload)).digest("hex");

  const readAttempt = async () => {
    const { data } = await supabase
      .from("ivo_action_attempts")
      .select("id, status, input_summary, entity_id")
      .eq("user_id", userId)
      .eq("idempotency_key", attemptKey)
      .maybeSingle();
    return data as {
      id: string;
      status: string;
      input_summary: Json;
      entity_id: string | null;
    } | null;
  };
  const readHash = (attempt: Awaited<ReturnType<typeof readAttempt>>) =>
    attempt?.input_summary &&
    typeof attempt.input_summary === "object" &&
    !Array.isArray(attempt.input_summary)
      ? String(attempt.input_summary.inputHash ?? "")
      : "";

  let attempt = await readAttempt();
  if (attempt && readHash(attempt) !== hash) {
    return { ok: false, error: "This action conflicts with an earlier request." };
  }
  if (attempt?.status === "succeeded" && attempt.entity_id) {
    return (await readCompleted(attempt.entity_id, userId))
      ?? { ok: false, error: "This action was already completed." };
  }
  if (attempt?.status === "executing") {
    return { ok: false, error: "This action is already being processed." };
  }

  let attemptId: string | null = null;
  if (attempt?.status === "failed") {
    const { data } = await supabase
      .from("ivo_action_attempts")
      .update({ status: "executing", error_code: null } as never)
      .eq("id", attempt.id)
      .eq("user_id", userId)
      .eq("status", "failed")
      .select("id")
      .maybeSingle();
    attemptId = (data as { id?: string } | null)?.id ?? null;
  } else if (!attempt) {
    const { data, error } = await supabase
      .from("ivo_action_attempts")
      .insert({
        conversation_id: parsed.data.conversationId,
        run_id: parsed.data.runId ?? null,
        user_id: userId,
        tool_key: toolKey,
        idempotency_key: attemptKey,
        approval_state: ivoToolApprovalState(toolKey),
        status: "executing",
        input_summary: {
          inputHash: hash,
          policy: ivoToolPolicy(toolKey),
          ...safeInputSummary,
        },
        entity_type: entityType,
      } as never)
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") {
      attempt = await readAttempt();
      if (!attempt || readHash(attempt) !== hash) {
        return { ok: false, error: "This action conflicts with an earlier request." };
      }
      if (attempt.status === "succeeded" && attempt.entity_id) {
        return (await readCompleted(attempt.entity_id, userId))
          ?? { ok: false, error: "This action was already completed." };
      }
      return { ok: false, error: "This action is already being processed." };
    }
    if (error) log.warn("ivo.tool.explicit_creation_claim_failed", { toolKey, code: error.code });
    attemptId = (data as { id?: string } | null)?.id ?? null;
  }
  if (!attemptId) return { ok: false, error: "Ivo couldn't safely start this action." };

  try {
    const result = await invoke();
    const entityId = result.ok ? resultEntityId(result) : null;
    const succeeded = result.ok && Boolean(entityId);
    await supabase
      .from("ivo_action_attempts")
      .update({
        status: succeeded ? "succeeded" : "failed",
        error_code: succeeded ? null : "CREATION_REJECTED",
        output_summary: succeeded ? { completed: true } : {},
        entity_id: entityId,
      } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    if (result.ok && !entityId) {
      return { ok: false, error: "The action completed without a result id." };
    }
    return result;
  } catch (error) {
    await supabase
      .from("ivo_action_attempts")
      .update({ status: "failed", error_code: "CREATION_RUNTIME_ERROR" } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    log.warn("ivo.tool.explicit_creation_failed", {
      toolKey,
      error: error instanceof Error ? error.message : "unknown",
      entity: { type: "ivo_action_attempt", id: attemptId },
    });
    return { ok: false, error: "Ivo couldn't complete that action." };
  }
}

function normalizeFailure(value: unknown): DraftToolError {
  const raw = value as { error?: unknown; missing?: unknown; clientChoices?: unknown };
  const clientChoices = z.array(z.object({ id: z.string().uuid(), name: z.string().min(1) }))
    .safeParse(raw?.clientChoices);
  return {
    ok: false,
    error: typeof raw?.error === "string" ? raw.error : "Ivo couldn't create that draft.",
    ...(raw?.missing && typeof raw.missing === "object"
      ? { missing: raw.missing as AiMissingField }
      : {}),
    ...(clientChoices.success ? { clientChoices: clientChoices.data } : {}),
  };
}

function parseSections(value: string | null | undefined) {
  try {
    const parsed = JSON.parse(value ?? "[]");
    return z.array(sectionSchema).parse(parsed);
  } catch {
    return [];
  }
}

async function readInvoicePreview(entityId: string, userId: string): Promise<InvoiceRefinementSuccess | null> {
  const supabase = await getServerSupabase();
  const [{ data: invoiceRaw }, { data: lineRaw }] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, client_id, currency, subtotal, discount_amount, cgst_amount, sgst_amount, igst_amount, gst_amount, tax_mode, total_amount, due_date, status, terms, notes, is_export")
      .eq("id", entityId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("invoice_items")
      .select("description, quantity, unit_price")
      .eq("invoice_id", entityId)
      .order("position", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  const invoice = invoiceRaw as Record<string, unknown> | null;
  const line = lineRaw as Record<string, unknown> | null;
  if (!invoice || !line) return null;
  const { data: clientRaw } = invoice.client_id
    ? await supabase
        .from("clients")
        .select("full_name, business_name, email, phone")
        .eq("id", String(invoice.client_id))
        .eq("user_id", userId)
        .maybeSingle()
    : { data: null };
  const client = clientRaw as Record<string, unknown> | null;
  const quantity = Number(line.quantity ?? 1);
  const unitPrice = Number(line.unit_price ?? 0);
  const preview = invoicePreviewSchema.safeParse({
    id: invoice.id,
    invoiceNumber: invoice.invoice_number,
    clientName: client?.business_name || client?.full_name || "Selected client",
    clientEmail: client?.email ?? null,
    clientPhone: client?.phone ?? null,
    description: line.description ?? "Professional services",
    quantity,
    unitPrice,
    originalSubtotal: quantity * unitPrice,
    discount: Number(invoice.discount_amount ?? 0),
    subtotal: Number(invoice.subtotal ?? 0),
    cgstAmount: Number(invoice.cgst_amount ?? 0),
    sgstAmount: Number(invoice.sgst_amount ?? 0),
    igstAmount: Number(invoice.igst_amount ?? 0),
    taxTotal: Number(invoice.gst_amount ?? 0),
    taxMode: invoice.tax_mode,
    totalAmount: Number(invoice.total_amount ?? 0),
    currency: invoice.currency,
    dueDate: invoice.due_date,
    status: invoice.status,
    terms: invoice.terms ?? null,
    notes: invoice.notes ?? null,
    isExport: Boolean(invoice.is_export),
  });
  return preview.success
    ? { ok: true, data: preview.data, message: "Invoice refinement already completed." }
    : null;
}

async function readContractPreview(entityId: string, userId: string): Promise<ContractRefinementSuccess | null> {
  const supabase = await getServerSupabase();
  const { data: contractRaw } = await supabase
    .from("contracts")
    .select("id, title, kind, client_id, project_id, value_amount, currency, content")
    .eq("id", entityId)
    .eq("user_id", userId)
    .maybeSingle();
  const contract = contractRaw as Record<string, unknown> | null;
  if (!contract) return null;
  const [{ data: clientRaw }, { data: projectRaw }] = await Promise.all([
    contract.client_id
      ? supabase
          .from("clients")
          .select("full_name, business_name, email, is_foreign")
          .eq("id", String(contract.client_id))
          .eq("user_id", userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    contract.project_id
      ? supabase
          .from("projects")
          .select("name")
          .eq("id", String(contract.project_id))
          .eq("user_id", userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const client = clientRaw as Record<string, unknown> | null;
  const project = projectRaw as Record<string, unknown> | null;
  const preview = contractPreviewSchema.safeParse({
    id: contract.id,
    title: contract.title,
    kind: contract.kind,
    clientName: client?.business_name || client?.full_name || "Selected client",
    clientEmail: client?.email ?? null,
    projectName: project?.name ?? null,
    valueAmount: contract.value_amount == null ? null : Number(contract.value_amount),
    currency: contract.currency,
    sections: parseSections(contract.content as string | null),
    isInternational: Boolean(client?.is_foreign),
  });
  return preview.success
    ? { ok: true, data: preview.data, message: "Contract refinement already completed." }
    : null;
}

async function readWelcomePreview(entityId: string, userId: string): Promise<WelcomeRefinementSuccess | null> {
  const supabase = await getServerSupabase();
  const { data: documentRaw } = await supabase
    .from("welcome_documents")
    .select("id, title, intro, content, client_id, project_id")
    .eq("id", entityId)
    .eq("user_id", userId)
    .maybeSingle();
  const document = documentRaw as Record<string, unknown> | null;
  if (!document) return null;
  const [{ data: clientRaw }, { data: projectRaw }] = await Promise.all([
    document.client_id
      ? supabase
          .from("clients")
          .select("full_name, business_name, email, phone")
          .eq("id", String(document.client_id))
          .eq("user_id", userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    document.project_id
      ? supabase
          .from("projects")
          .select("name")
          .eq("id", String(document.project_id))
          .eq("user_id", userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const client = clientRaw as Record<string, unknown> | null;
  const project = projectRaw as Record<string, unknown> | null;
  const preview = welcomePreviewSchema.safeParse({
    id: document.id,
    title: document.title,
    intro: document.intro ?? null,
    sections: parseSections(document.content as string | null),
    clientName: client?.business_name || client?.full_name || null,
    clientEmail: client?.email ?? null,
    clientPhone: client?.phone ?? null,
    projectName: project?.name ?? null,
  });
  return preview.success
    ? { ok: true, data: preview.data, message: "Welcome document refinement already completed." }
    : null;
}

async function readUnbilledInvoicePreview(
  entityId: string,
  userId: string,
): Promise<Extract<UnbilledInvoiceToolResult, { ok: true }> | null> {
  const supabase = await getServerSupabase();
  const [{ data: invoiceRaw }, lineResult, { data: timeRows }] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, client_id, total_amount, currency")
      .eq("id", entityId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("invoice_items")
      .select("id", { count: "exact", head: true })
      .eq("invoice_id", entityId),
    supabase
      .from("time_entries")
      .select("duration_seconds")
      .eq("invoice_id", entityId)
      .eq("user_id", userId),
  ]);
  const invoice = invoiceRaw as Record<string, unknown> | null;
  if (!invoice) return null;
  const { data: clientRaw } = invoice.client_id
    ? await supabase
        .from("clients")
        .select("full_name, business_name")
        .eq("id", String(invoice.client_id))
        .eq("user_id", userId)
        .maybeSingle()
    : { data: null };
  const client = clientRaw as Record<string, unknown> | null;
  const seconds = ((timeRows as Array<{ duration_seconds?: number | null }> | null) ?? [])
    .reduce((sum, row) => sum + Number(row.duration_seconds ?? 0), 0);
  const preview = unbilledInvoicePreviewSchema.safeParse({
    id: invoice.id,
    invoiceNumber: invoice.invoice_number,
    clientName: client?.business_name || client?.full_name || "your client",
    totalAmount: Number(invoice.total_amount ?? 0),
    currency: invoice.currency,
    hours: Math.round((seconds / 3600) * 100) / 100,
    lineCount: lineResult.count ?? 0,
  });
  return preview.success
    ? { ok: true, data: preview.data, message: "Unbilled-time invoice already created." }
    : null;
}

async function runApprovedStatusTool<T extends { ok: boolean; error?: string }>(
  toolKey:
    | "invoice.approve"
    | "invoice.mark_paid"
    | "proposal.convert_contract"
    | "proposal.convert_project"
    | "portal.create_invite"
    | "welcome_document.publish"
    | "invoice.whatsapp_prepare"
    | "contract.whatsapp_prepare"
    | "welcome_document.whatsapp_prepare"
    | "payment_claim.confirm"
    | "payment_claim.reject"
    | "milestone.invoice"
    | "invoice.reminders_pause"
    | "invoice.reminders_resume"
    | "client.reminders_pause"
    | "client.reminders_resume"
    | "credit_note.issue"
    | "invoice.whatsapp_reminder",
  entityType: "invoice" | "proposal" | "contract" | "welcome_document" | "portal" | "payment_claim" | "payment_milestone" | "client",
  rawInput: z.input<typeof statusToolInputSchema>,
  invoke: (entityId: string) => Promise<T>,
  readCompleted: (entityId: string, userId: string) => Promise<T | null>,
  completedEntity?: (result: T) => { entityType: "portal"; entityId: string } | null,
): Promise<T | ToolRuntimeError> {
  assertIvoToolPath(toolKey, "approved");
  const parsed = statusToolInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "The Ivo status action is invalid." };
  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false, error: "This Ivo action is no longer available." };
  const { supabase, userId } = context;
  // Track 4.2: an approval card carries its own id, so the same action can be
  // approved again later (pause → resume → pause) while a double click on one
  // card still runs once.
  // Existing tools (incl. one-time conversions) stay keyed to the entity alone.
  const requestKey = `${toolKey}:${parsed.data.entityId}` + (parsed.data.approvalId ? `:${parsed.data.approvalId}` : "");
  const hash = createHash("sha256").update(requestKey).digest("hex");

  const readAttempt = async () => {
    const { data } = await supabase
      .from("ivo_action_attempts")
      .select("id, status, entity_id")
      .eq("user_id", userId)
      .eq("idempotency_key", requestKey)
      .maybeSingle();
    return data as { id: string; status: string; entity_id: string | null } | null;
  };

  let attempt = await readAttempt();
  if (attempt?.status === "succeeded") {
    return (await readCompleted(parsed.data.entityId, userId))
      ?? { ok: false, error: "This action was already completed." };
  }
  if (attempt?.status === "executing") {
    return { ok: false, error: "This action is already being processed." };
  }

  let attemptId: string | null = null;
  if (attempt?.status === "failed") {
    const { data: retried } = await supabase
      .from("ivo_action_attempts")
      .update({ status: "executing", error_code: null } as never)
      .eq("id", attempt.id)
      .eq("user_id", userId)
      .eq("status", "failed")
      .select("id")
      .maybeSingle();
    attemptId = (retried as { id?: string } | null)?.id ?? null;
  } else if (!attempt) {
    const { data: inserted, error: insertError } = await supabase
      .from("ivo_action_attempts")
      .insert({
        conversation_id: parsed.data.conversationId,
        run_id: parsed.data.runId ?? null,
        user_id: userId,
        tool_key: toolKey,
        idempotency_key: requestKey,
        approval_state: ivoToolApprovalState(toolKey),
        status: "executing",
        input_summary: { inputHash: hash, policy: ivoToolPolicy(toolKey) },
        entity_type: entityType,
        // A portal id does not exist until creation succeeds. Keeping the
        // pending/failed receipt unlinked avoids treating the source project
        // id as though it were a portal route; success replaces this below.
        entity_id: entityType === "portal" ? null : parsed.data.entityId,
      } as never)
      .select("id")
      .maybeSingle();
    if (insertError?.code === "23505") {
      attempt = await readAttempt();
      if (attempt?.status === "succeeded") {
        return (await readCompleted(parsed.data.entityId, userId))
          ?? { ok: false, error: "This action was already completed." };
      }
      return { ok: false, error: "This action is already being processed." };
    }
    if (insertError) {
      log.warn("ivo.tool.status_claim_failed", { toolKey, code: insertError.code });
    }
    attemptId = (inserted as { id?: string } | null)?.id ?? null;
  }

  if (!attemptId) return { ok: false, error: "Ivo couldn't safely start this action." };
  try {
    let result = await invoke(parsed.data.entityId);
    if (result.ok) {
      const verified = await readCompleted(parsed.data.entityId, userId);
      if (!verified) {
        result = {
          ok: false,
          error: "Ivo made the change but could not verify it. Check the record before retrying.",
        } as T;
      }
    }
    const completed = result.ok ? completedEntity?.(result) : null;
    await supabase
      .from("ivo_action_attempts")
      .update({
        status: result.ok ? "succeeded" : "failed",
        error_code: result.ok ? null : "TOOL_REJECTED",
        output_summary: result.ok ? { completed: true } : {},
        ...(completed
          ? { entity_type: completed.entityType, entity_id: completed.entityId }
          : {}),
      } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    return result;
  } catch (error) {
    await supabase
      .from("ivo_action_attempts")
      .update({ status: "failed", error_code: "TOOL_RUNTIME_ERROR" } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    log.warn("ivo.tool.status_execution_failed", {
      toolKey,
      error: error instanceof Error ? error.message : "unknown",
      entity: { type: "ivo_action_attempt", id: attemptId },
    });
    return { ok: false, error: "Ivo couldn't complete that status change." };
  }
}

async function runPreparedActionTool(
  toolKey: "prepared_action.send" | "prepared_action.dismiss",
  rawInput: z.input<typeof preparedActionToolInputSchema>,
  expectedStatus: "approved" | "dismissed",
  invoke: (actionId: string) => Promise<{ ok: boolean; error?: string }>,
) {
  assertIvoToolPath(toolKey, "approved");
  const parsed = preparedActionToolInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false as const, error: "The prepared action request is invalid." };
  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false as const, error: "This prepared action is no longer available." };
  const { supabase, userId } = context;
  const requestKey = `${toolKey}:${parsed.data.requestId}`;

  const { data: actionRaw } = await supabase
    .from("ivo_prepared_actions")
    .select("id, status, subject, body, recipient_email, updated_at")
    .eq("id", parsed.data.actionId)
    .eq("user_id", userId)
    .maybeSingle();
  const action = actionRaw as Record<string, unknown> | null;
  if (!action) return { ok: false as const, error: "This prepared action no longer exists." };
  const inputHash = createHash("sha256")
    .update(JSON.stringify({
      toolKey,
      actionId: parsed.data.actionId,
      subject: action.subject,
      body: action.body,
      recipientEmail: action.recipient_email,
      updatedAt: action.updated_at,
    }))
    .digest("hex");

  const { data: existingRaw } = await supabase
    .from("ivo_action_attempts")
    .select("id, status, input_summary")
    .eq("user_id", userId)
    .eq("idempotency_key", requestKey)
    .maybeSingle();
  const existing = existingRaw as { id: string; status: string; input_summary: Json } | null;
  const existingHash = existing?.input_summary && typeof existing.input_summary === "object" &&
    !Array.isArray(existing.input_summary) ? String(existing.input_summary.inputHash ?? "") : "";
  if (existing && existingHash !== inputHash) {
    return { ok: false as const, error: "This prepared draft changed. Please review it again." };
  }
  if (existing?.status === "succeeded") {
    return action.status === expectedStatus
      ? { ok: true as const, message: "This prepared action was already completed." }
      : { ok: false as const, error: "The prepared action no longer matches its receipt." };
  }
  if (existing?.status === "executing") {
    return { ok: false as const, error: "This prepared action is already being processed." };
  }
  if (action.status !== "ready") {
    return { ok: false as const, error: "This prepared action was already handled." };
  }

  let attemptId: string | null = null;
  if (existing?.status === "failed") {
    const { data: claimed } = await supabase
      .from("ivo_action_attempts")
      .update({ status: "executing", error_code: null } as never)
      .eq("id", existing.id)
      .eq("user_id", userId)
      .eq("status", "failed")
      .select("id")
      .maybeSingle();
    attemptId = (claimed as { id?: string } | null)?.id ?? null;
  } else {
    const { data: inserted, error } = await supabase
      .from("ivo_action_attempts")
      .insert({
        conversation_id: parsed.data.conversationId,
        run_id: parsed.data.runId ?? null,
        user_id: userId,
        tool_key: toolKey,
        idempotency_key: requestKey,
        approval_state: ivoToolApprovalState(toolKey),
        status: "executing",
        input_summary: { inputHash, policy: ivoToolPolicy(toolKey) },
        entity_type: "prepared_action",
        entity_id: parsed.data.actionId,
      } as never)
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") {
      return { ok: false as const, error: "This prepared action is already being processed." };
    }
    if (error) log.warn("ivo.tool.prepared_claim_failed", { toolKey, code: error.code });
    attemptId = (inserted as { id?: string } | null)?.id ?? null;
  }
  if (!attemptId) return { ok: false as const, error: "Ivo couldn't safely start this action." };

  try {
    const result = await invoke(parsed.data.actionId);
    const { data: verifiedRaw } = result.ok
      ? await supabase.from("ivo_prepared_actions").select("status")
          .eq("id", parsed.data.actionId).eq("user_id", userId).maybeSingle()
      : { data: null };
    const verified = (verifiedRaw as { status?: string } | null)?.status === expectedStatus;
    const succeeded = result.ok && verified;
    await supabase.from("ivo_action_attempts").update({
      status: succeeded ? "succeeded" : "failed",
      error_code: succeeded ? null : result.ok ? "VERIFY_FAILED" : "ACTION_FAILED",
      output_summary: succeeded ? { completed: true } : {},
    } as never).eq("id", attemptId).eq("user_id", userId);
    return succeeded
      ? { ok: true as const, message: expectedStatus === "approved" ? "Prepared follow-up sent." : "Prepared follow-up dismissed." }
      : { ok: false as const, error: result.error ?? "Ivo couldn't verify that action." };
  } catch (error) {
    await supabase.from("ivo_action_attempts")
      .update({ status: "failed", error_code: "TOOL_RUNTIME_ERROR" } as never)
      .eq("id", attemptId).eq("user_id", userId);
    log.warn("ivo.tool.prepared_execution_failed", {
      toolKey,
      error: error instanceof Error ? error.message : "unknown",
      entity: { type: "ivo_action_attempt", id: attemptId },
    });
    return { ok: false as const, error: "Ivo couldn't complete that prepared action." };
  }
}

async function runPreparedActionUpdateTool(
  toolKey: "prepared_action.update",
  rawInput: z.input<typeof preparedActionUpdateToolInputSchema>,
) {
  assertIvoToolPath(toolKey, "draft");
  const parsed = preparedActionUpdateToolInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false as const, error: "The prepared draft revision is invalid." };
  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false as const, error: "This prepared draft is no longer available." };
  const { supabase, userId } = context;
  const attemptKey = `${toolKey}:${parsed.data.requestId}`;
  const inputHash = createHash("sha256")
    .update(JSON.stringify({
      toolKey,
      actionId: parsed.data.actionId,
      subject: parsed.data.subject,
      body: parsed.data.body,
      expectedUpdatedAt: parsed.data.expectedUpdatedAt,
    }))
    .digest("hex");

  const { data: existingRaw } = await supabase
    .from("ivo_action_attempts")
    .select("id, status, input_summary")
    .eq("user_id", userId)
    .eq("idempotency_key", attemptKey)
    .maybeSingle();
  const existing = existingRaw as { id: string; status: string; input_summary: Json } | null;
  const existingHash =
    existing?.input_summary &&
    typeof existing.input_summary === "object" &&
    !Array.isArray(existing.input_summary)
      ? String(existing.input_summary.inputHash ?? "")
      : "";
  if (existing && existingHash !== inputHash) {
    return { ok: false as const, error: "This save request conflicts with an earlier revision." };
  }
  if (existing?.status === "executing") {
    return { ok: false as const, error: "This draft revision is already being saved." };
  }
  if (existing?.status === "succeeded") {
    const { data } = await supabase
      .from("ivo_prepared_actions")
      .select("subject, body, updated_at, status")
      .eq("id", parsed.data.actionId)
      .eq("user_id", userId)
      .maybeSingle();
    const action = data as { subject?: string; body?: string; updated_at?: string; status?: string } | null;
    return action?.status === "ready" &&
      action.subject === parsed.data.subject &&
      action.body === parsed.data.body &&
      action.updated_at
      ? {
          ok: true as const,
          data: { subject: action.subject, body: action.body, updatedAt: action.updated_at },
        }
      : { ok: false as const, error: "The saved draft no longer matches this revision." };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("ivo_action_attempts")
    .insert({
      conversation_id: parsed.data.conversationId,
      run_id: parsed.data.runId ?? null,
      user_id: userId,
      tool_key: toolKey,
      idempotency_key: attemptKey,
      approval_state: ivoToolApprovalState(toolKey),
      status: "executing",
      input_summary: {
        inputHash,
        policy: ivoToolPolicy(toolKey),
        subjectLength: parsed.data.subject.length,
        bodyLength: parsed.data.body.length,
      },
      entity_type: "prepared_action",
      entity_id: parsed.data.actionId,
    } as never)
    .select("id")
    .maybeSingle();
  if (insertError?.code === "23505") {
    return { ok: false as const, error: "This draft revision is already being saved." };
  }
  if (insertError || !inserted) {
    return { ok: false as const, error: "Ivo couldn't safely start that draft revision." };
  }
  const attemptId = (inserted as { id: string }).id;

  const result = await updateIvoPreparedActionDraft({
    id: parsed.data.actionId,
    subject: parsed.data.subject,
    body: parsed.data.body,
    expectedUpdatedAt: parsed.data.expectedUpdatedAt,
  });
  const { data: verifiedRaw } = result.ok
    ? await supabase
        .from("ivo_prepared_actions")
        .select("subject, body, updated_at, status")
        .eq("id", parsed.data.actionId)
        .eq("user_id", userId)
        .maybeSingle()
    : { data: null };
  const verified = verifiedRaw as {
    subject?: string;
    body?: string;
    updated_at?: string;
    status?: string;
  } | null;
  const succeeded =
    result.ok &&
    verified?.status === "ready" &&
    verified.subject === parsed.data.subject &&
    verified.body === parsed.data.body &&
    Boolean(verified.updated_at);

  await supabase
    .from("ivo_action_attempts")
    .update({
      status: succeeded ? "succeeded" : "failed",
      error_code: succeeded ? null : result.ok ? "VERIFY_FAILED" : "ACTION_FAILED",
      output_summary: succeeded ? { completed: true } : {},
    } as never)
    .eq("id", attemptId)
    .eq("user_id", userId);

  return succeeded
    ? {
        ok: true as const,
        data: {
          subject: verified!.subject!,
          body: verified!.body!,
          updatedAt: verified!.updated_at!,
        },
      }
    : { ok: false as const, error: result.ok ? "Ivo couldn't verify that revision." : result.error };
}

async function runApprovedEmailTool(
  toolKey: "invoice.email" | "proposal.email" | "contract.email" | "welcome_document.email" | "invoice.remind_one" | "questionnaire.send",
  entityType: "invoice" | "proposal" | "contract" | "welcome_document" | "questionnaire",
  rawInput: z.input<typeof deliveryToolInputSchema>,
  invoke: (entityId: string, requestId: string) => Promise<{ ok: boolean; error?: string; message?: string }>,
) {
  assertIvoToolPath(toolKey, "approved");
  const parsed = deliveryToolInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false as const, error: "The Ivo delivery request is invalid." };
  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false as const, error: "This Ivo delivery is no longer available." };
  const { supabase, userId } = context;
  const attemptKey = `${toolKey}:${parsed.data.requestId}`;
  const inputHash = createHash("sha256")
    .update(`${toolKey}:${parsed.data.entityId}:${parsed.data.requestId}:${parsed.data.contextId ?? ""}`)
    .digest("hex");

  const { data: existingRaw } = await supabase
    .from("ivo_action_attempts")
    .select("id, status, input_summary")
    .eq("user_id", userId)
    .eq("idempotency_key", attemptKey)
    .maybeSingle();
  const existing = existingRaw as { id: string; status: string; input_summary: Json } | null;
  const existingHash =
    existing?.input_summary &&
    typeof existing.input_summary === "object" &&
    !Array.isArray(existing.input_summary)
      ? String(existing.input_summary.inputHash ?? "")
      : "";
  if (existing && existingHash !== inputHash) {
    return { ok: false as const, error: "This delivery request conflicts with an earlier action." };
  }
  if (existing?.status === "succeeded") {
    return { ok: true as const, message: "This delivery was already completed." };
  }
  if (existing?.status === "executing") {
    return { ok: false as const, error: "This delivery is already being processed." };
  }

  let attemptId: string | null = null;
  if (existing?.status === "failed") {
    const { data: claimed } = await supabase
      .from("ivo_action_attempts")
      .update({ status: "executing", error_code: null } as never)
      .eq("id", existing.id)
      .eq("user_id", userId)
      .eq("status", "failed")
      .select("id")
      .maybeSingle();
    attemptId = (claimed as { id?: string } | null)?.id ?? null;
  } else {
    const { data: inserted, error } = await supabase
      .from("ivo_action_attempts")
      .insert({
        conversation_id: parsed.data.conversationId,
        run_id: parsed.data.runId ?? null,
        user_id: userId,
        tool_key: toolKey,
        idempotency_key: attemptKey,
        approval_state: ivoToolApprovalState(toolKey),
        status: "executing",
        input_summary: { inputHash, policy: ivoToolPolicy(toolKey) },
        entity_type: entityType,
        entity_id: parsed.data.entityId,
      } as never)
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") {
      return { ok: false as const, error: "This delivery is already being processed." };
    }
    if (error) log.warn("ivo.tool.delivery_claim_failed", { toolKey, code: error.code });
    attemptId = (inserted as { id?: string } | null)?.id ?? null;
  }
  if (!attemptId) return { ok: false as const, error: "Ivo couldn't safely start this delivery." };

  try {
    const result = await invoke(parsed.data.entityId, parsed.data.requestId);
    await supabase
      .from("ivo_action_attempts")
      .update({
        status: result.ok ? "succeeded" : "failed",
        error_code: result.ok ? null : "DELIVERY_FAILED",
        output_summary: result.ok ? { completed: true } : {},
      } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    return result.ok
      ? { ok: true as const, message: result.message ?? "Delivery completed." }
      : { ok: false as const, error: result.error ?? "Delivery failed." };
  } catch (error) {
    await supabase
      .from("ivo_action_attempts")
      .update({ status: "failed", error_code: "DELIVERY_RUNTIME_ERROR" } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    log.warn("ivo.tool.delivery_execution_failed", {
      toolKey,
      error: error instanceof Error ? error.message : "unknown",
      entity: { type: "ivo_action_attempt", id: attemptId },
    });
    return { ok: false as const, error: "Ivo couldn't complete that delivery." };
  }
}

export async function createClientIvoToolAction(input: ToolInput) {
  const result = await runCreateTool<ClientToolResult>(
    "client.create",
    "client",
    input,
    (value) => createClientFromAiAction(value),
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("clients")
        .select("id, full_name, business_name, email, phone")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const row = data as {
        id: string;
        full_name: string;
        business_name: string | null;
        email: string | null;
        phone: string | null;
      } | null;
      const parsed = cachedClientSchema.safeParse(row && {
        id: row.id,
        fullName: row.full_name,
        businessName: row.business_name ?? "",
        email: row.email ?? "",
        phone: row.phone ?? "",
      });
      return parsed.success
        ? { ok: true as const, data: parsed.data, message: undefined }
        : null;
    },
  );
  if (result.ok) {
    return {
      ...result,
      response: entityResponse("result", "Client created.", {
        type: "entity_result",
        entityType: "client",
        entityId: result.data.id,
      }),
    };
  }
  if ("needsConfirm" in result && result.needsConfirm) {
    return {
      ...result,
      response: confirmationResponse(input.idempotencyKey, result.summary.title),
    };
  }
  return result;
}

export async function createProjectIvoToolAction(input: ToolInput) {
  const result = await runCreateTool<ProjectToolResult>(
    "project.create",
    "project",
    input,
    (value) => createProjectFromAiAction(value),
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("projects")
        .select("id, name, description")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const parsed = cachedProjectSchema.safeParse(data);
      return parsed.success
        ? { ok: true as const, data: parsed.data, message: undefined }
        : null;
    },
  );
  if (result.ok) {
    return {
      ...result,
      response: entityResponse("result", "Project created.", {
        type: "entity_result",
        entityType: "project",
        entityId: result.data.id,
      }),
    };
  }
  if ("needsConfirm" in result && result.needsConfirm) {
    return {
      ...result,
      response: confirmationResponse(input.idempotencyKey, result.summary.title),
    };
  }
  return result;
}

export async function createPortalIvoToolAction(input: ToolInput) {
  const result = await runCreateTool<PortalToolResult>(
    "portal.create_invite",
    "portal",
    input,
    (value) => createPortalFromAiAction(value),
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data: portalRaw } = await supabase
        .from("portals")
        .select("id, name, client_id")
        .eq("id", entityId)
        .eq("owner_user_id", userId)
        .eq("status", "active")
        .is("deleted_at", null)
        .maybeSingle();
      const portal = portalRaw as { id: string; name: string; client_id: string | null } | null;
      if (!portal) return null;
      const { data: clientRaw } = portal.client_id
        ? await supabase
            .from("clients")
            .select("full_name, business_name, email")
            .eq("id", portal.client_id)
            .eq("user_id", userId)
            .maybeSingle()
        : { data: null };
      const client = clientRaw as {
        full_name?: string | null;
        business_name?: string | null;
        email?: string | null;
      } | null;
      return {
        ok: true as const,
        data: {
          id: portal.id,
          name: portal.name,
          clientName: client?.business_name || client?.full_name || "Client",
          clientEmail: client?.email || "",
        },
        message: "Client portal already exists.",
      };
    },
  );
  if (result.ok) {
    return {
      ...result,
      response: entityResponse("result", result.message ?? "Client portal created and invitation sent.", {
        type: "entity_result",
        entityType: "portal",
        entityId: result.data.id,
      }),
    };
  }
  if ("needsConfirm" in result && result.needsConfirm) {
    return {
      ...result,
      response: confirmationResponse(input.idempotencyKey, result.summary.title),
    };
  }
  return result;
}

export async function createTimeEntryIvoToolAction(input: ToolInput) {
  const result = await runCreateTool<TimeEntryToolResult>(
    "time_entry.create",
    "time_entry",
    input,
    (value) => createTimeEntryFromAiAction(value),
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("time_entries")
        .select("id, description, duration_seconds, billable, hourly_rate")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const row = data as {
        id: string;
        description: string;
        duration_seconds: number;
        billable: boolean;
        hourly_rate: number;
      } | null;
      const duration = Number(row?.duration_seconds ?? 0);
      const parsed = cachedTimeEntrySchema.safeParse(row && {
        id: row.id,
        description: row.description,
        hours: Math.floor(duration / 3600),
        minutes: Math.round((duration % 3600) / 60),
        billable: row.billable,
        hourlyRate: Number(row.hourly_rate ?? 0),
      });
      return parsed.success
        ? { ok: true as const, data: parsed.data, message: "Action already completed." }
        : null;
    },
  );
  if (result.ok) {
    return {
      ...result,
      response: entityResponse("result", "Time entry logged.", {
        type: "entity_result",
        entityType: "time_entry",
        entityId: result.data.id,
      }),
    };
  }
  if ("needsConfirm" in result && result.needsConfirm) {
    return {
      ...result,
      response: confirmationResponse(input.idempotencyKey, result.summary.title),
    };
  }
  return result;
}

export async function createInvoiceDraftIvoToolAction(
  input: ToolInput,
) {
  const result = await runImmediateDraftTool(
    "invoice.draft",
    "invoice",
    input,
    (value) => createInvoiceFromAiAction(value),
    (value) => {
      const raw = value as { ok?: boolean; data?: { preview?: unknown } };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = invoicePreviewSchema.safeParse(raw.data?.preview);
      return preview.success
        ? { ok: true, data: { preview: preview.data }, message: "Invoice draft created." }
        : { ok: false, error: "The invoice draft response was invalid." };
    },
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const [{ data: invoiceRaw }, { data: lineRaw }] = await Promise.all([
        supabase
          .from("invoices")
          .select("id, invoice_number, client_id, currency, subtotal, discount_amount, cgst_amount, sgst_amount, igst_amount, gst_amount, tax_mode, total_amount, due_date, status, terms, notes, is_export")
          .eq("id", entityId)
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("invoice_items")
          .select("description, quantity, unit_price")
          .eq("invoice_id", entityId)
          .order("position", { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);
      const invoice = invoiceRaw as Record<string, unknown> | null;
      const line = lineRaw as Record<string, unknown> | null;
      if (!invoice || !line) return null;
      const { data: clientRaw } = invoice.client_id
        ? await supabase
            .from("clients")
            .select("full_name, business_name, email, phone")
            .eq("id", String(invoice.client_id))
            .eq("user_id", userId)
            .maybeSingle()
        : { data: null };
      const client = clientRaw as Record<string, unknown> | null;
      const quantity = Number(line.quantity ?? 1);
      const unitPrice = Number(line.unit_price ?? 0);
      const preview = invoicePreviewSchema.safeParse({
        id: invoice.id,
        invoiceNumber: invoice.invoice_number,
        clientName: client?.business_name || client?.full_name || "Selected client",
        clientEmail: client?.email ?? null,
        clientPhone: client?.phone ?? null,
        description: line.description ?? "Professional services",
        quantity,
        unitPrice,
        originalSubtotal: quantity * unitPrice,
        discount: Number(invoice.discount_amount ?? 0),
        subtotal: Number(invoice.subtotal ?? 0),
        cgstAmount: Number(invoice.cgst_amount ?? 0),
        sgstAmount: Number(invoice.sgst_amount ?? 0),
        igstAmount: Number(invoice.igst_amount ?? 0),
        taxTotal: Number(invoice.gst_amount ?? 0),
        taxMode: invoice.tax_mode,
        totalAmount: Number(invoice.total_amount ?? 0),
        currency: invoice.currency,
        dueDate: invoice.due_date,
        status: invoice.status,
        terms: invoice.terms ?? null,
        notes: invoice.notes ?? null,
        isExport: Boolean(invoice.is_export),
      });
      return preview.success
        ? { ok: true, data: { preview: preview.data }, message: "Invoice draft created." }
        : null;
    },
  );
  if (!result.ok) return result;
  return {
    ...result,
    response: entityResponse("preview", "Invoice draft ready for review.", {
      type: "entity_preview",
      entityType: "invoice",
      entityId: result.data.preview.id,
      variant: "draft",
    }),
  };
}

export async function createUnbilledTimeInvoiceIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  requestId: string;
  clientId?: string;
}): Promise<UnbilledInvoiceToolResult> {
  const clientId = input.clientId?.trim();
  if (clientId && !z.string().uuid().safeParse(clientId).success) {
    return { ok: false, error: "The selected client is invalid." };
  }
  return runImmediateDraftTool(
    "invoice.unbilled_draft",
    "invoice",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      idempotencyKey: input.requestId,
      fields: {},
      clientId,
      confirm: false,
    },
    (value) => invoiceUnbilledTimeFromAiAction({ clientId: value.clientId }),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = unbilledInvoicePreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true, data: preview.data, message: "Unbilled-time invoice created." }
        : { ok: false, error: "The unbilled-time invoice response was invalid." };
    },
    readUnbilledInvoicePreview,
  );
}

export async function createMeetingDraftIvoToolAction(input: ToolInput) {
  const result = await runCreateTool<MeetingToolResult>(
    "meeting.create",
    "meeting",
    input,
    (value) => createMeetingFromAiAction(value),
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data: meetingRaw } = await supabase
        .from("meetings")
        .select("id, public_token, topic, client_id, duration_minutes")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const meeting = meetingRaw as Record<string, unknown> | null;
      if (!meeting) return null;
      const { data: clientRaw } = meeting.client_id
        ? await supabase
            .from("clients")
            .select("full_name, business_name")
            .eq("id", String(meeting.client_id))
            .eq("user_id", userId)
            .maybeSingle()
        : { data: null };
      const client = clientRaw as Record<string, unknown> | null;
      const parsed = meetingResultSchema.safeParse({
        id: meeting.id,
        publicToken: meeting.public_token,
        topic: meeting.topic,
        clientName: client?.business_name || client?.full_name || "your client",
        durationMinutes: Number(meeting.duration_minutes ?? 30),
      });
      return parsed.success ? { ok: true as const, data: parsed.data } : null;
    },
  );
  if (result.ok) {
    return {
      ...result,
      kind: "meeting" as const,
      meeting: result.data,
      response: entityResponse("result", "Meeting created and booking link prepared.", {
        type: "entity_result",
        entityType: "meeting",
        entityId: result.data.id,
      }),
    };
  }
  if ("needsConfirm" in result && result.needsConfirm) {
    return {
      ...result,
      response: confirmationResponse(input.idempotencyKey, result.summary.title),
    };
  }
  return result;
}

export async function createProposalDraftIvoToolAction(input: ToolInput) {
  const result = await runImmediateDraftTool(
    "proposal.create",
    "proposal",
    input,
    (value) => createProposalFromAiAction(value),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = proposalPreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true as const, data: preview.data, message: "Proposal draft created." }
        : { ok: false as const, error: "The proposal draft response was invalid." };
    },
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data: proposalRaw } = await supabase
        .from("proposals")
        .select("id, title, client_id, total_amount, currency")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const proposal = proposalRaw as Record<string, unknown> | null;
      if (!proposal) return null;
      const { data: clientRaw } = proposal.client_id
        ? await supabase
            .from("clients")
            .select("full_name, business_name")
            .eq("id", String(proposal.client_id))
            .eq("user_id", userId)
            .maybeSingle()
        : { data: null };
      const client = clientRaw as Record<string, unknown> | null;
      const parsed = proposalPreviewSchema.safeParse({
        id: proposal.id,
        title: proposal.title,
        clientName: client?.business_name || client?.full_name || "Selected client",
        total: Number(proposal.total_amount ?? 0),
        currency: String(proposal.currency || "INR"),
      });
      return parsed.success
        ? { ok: true as const, data: parsed.data, message: "Proposal draft created." }
        : null;
    },
  );
  if (!result.ok) return result;
  return {
    ...result,
    kind: "proposal" as const,
    proposal: result.data,
    response: entityResponse("result", "Proposal draft ready for review.", {
      type: "entity_result",
      entityType: "proposal",
      entityId: result.data.id,
    }),
  };
}

export async function createProjectQuestionnaireDraftIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  projectId: string;
  idempotencyKey: string;
}) {
  const result = await runImmediateDraftTool(
    "questionnaire.draft",
    "questionnaire",
    { ...input, fields: {}, confirm: false },
    (value) => createProjectQuestionnaireDraftFromAiAction({
      projectId: value.projectId ?? "",
      requestId: value.idempotencyKey,
    }),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = questionnaireDraftPreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true as const, data: preview.data, message: "Questionnaire draft created." }
        : { ok: false as const, error: "The questionnaire draft response was invalid." };
    },
    async (entityId, userId) => {
      const projectId = z.string().uuid().safeParse(input.projectId);
      if (!projectId.success) return null;
      const supabase = await getServerSupabase();
      const [{ data: questionnaireRaw }, { data: projectRaw }] = await Promise.all([
        supabase
          .from("questionnaires")
          .select("id, title, description, questions")
          .eq("id", entityId)
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("projects")
          .select("id, name, client_id")
          .eq("id", projectId.data)
          .eq("user_id", userId)
          .maybeSingle(),
      ]);
      const questionnaire = questionnaireRaw as Record<string, unknown> | null;
      const project = projectRaw as Record<string, unknown> | null;
      if (!questionnaire || !project) return null;
      const { data: clientRaw } = project.client_id
        ? await supabase
            .from("clients")
            .select("full_name, business_name")
            .eq("id", String(project.client_id))
            .eq("user_id", userId)
            .maybeSingle()
        : { data: null };
      const client = clientRaw as Record<string, unknown> | null;
      const preview = questionnaireDraftPreviewSchema.safeParse({
        id: questionnaire.id,
        projectId: project.id,
        projectName: project.name,
        clientName: client?.business_name || client?.full_name || "the client",
        title: questionnaire.title,
        description: questionnaire.description ?? null,
        questions: questionnaire.questions,
      });
      return preview.success
        ? { ok: true as const, data: preview.data, message: "Questionnaire draft created." }
        : null;
    },
  );
  if (!result.ok) return result;
  return {
    ...result,
    kind: "questionnaire" as const,
    questionnaire: result.data,
    response: entityResponse("result", "Questionnaire draft ready for review.", {
      type: "entity_result",
      entityType: "questionnaire",
      entityId: result.data.id,
      contextId: result.data.projectId,
    }),
  };
}

export async function createContractDraftIvoToolAction(
  input: ToolInput,
) {
  // Proposals are their own document type: create a real proposal in the
  // Proposals feature (its own table + builder) instead of a contract row.
  const typeField = String(
    (input.fields as Record<string, string> | undefined)?.type ?? "",
  );
  if (/proposal/i.test(typeField)) {
    // Defensive compatibility for an older router that represented proposals
    // as contract drafts. Still enter through the proposal tool so the action
    // gets its own policy, idempotency claim, verification, and receipt.
    return createProposalDraftIvoToolAction(input);
  }

  const result = await runImmediateDraftTool(
    "contract.draft",
    "contract",
    input,
    (value) => createContractFromAiAction(value),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = contractPreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true, data: preview.data, message: "Contract draft created." }
        : { ok: false, error: "The contract draft response was invalid." };
    },
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data: contractRaw } = await supabase
        .from("contracts")
        .select("id, title, kind, client_id, project_id, value_amount, currency, content")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const contract = contractRaw as Record<string, unknown> | null;
      if (!contract) return null;
      const [{ data: clientRaw }, { data: projectRaw }] = await Promise.all([
        contract.client_id
          ? supabase
              .from("clients")
              .select("full_name, business_name, email, is_foreign")
              .eq("id", String(contract.client_id))
              .eq("user_id", userId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        contract.project_id
          ? supabase
              .from("projects")
              .select("name")
              .eq("id", String(contract.project_id))
              .eq("user_id", userId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      const client = clientRaw as Record<string, unknown> | null;
      const project = projectRaw as Record<string, unknown> | null;
      const preview = contractPreviewSchema.safeParse({
        id: contract.id,
        title: contract.title,
        kind: contract.kind,
        clientName: client?.business_name || client?.full_name || "Selected client",
        clientEmail: client?.email ?? null,
        projectName: project?.name ?? null,
        valueAmount: contract.value_amount == null ? null : Number(contract.value_amount),
        currency: contract.currency,
        sections: parseSections(contract.content as string | null),
        isInternational: Boolean(client?.is_foreign),
      });
      return preview.success
        ? { ok: true, data: preview.data, message: "Contract draft created." }
        : null;
    },
  );
  if (!result.ok) return result;
  return {
    ...result,
    response: entityResponse("preview", "Contract draft ready for review.", {
      type: "entity_preview",
      entityType: "contract",
      entityId: result.data.id,
      variant: "draft",
    }),
  };
}

export async function createWelcomeDraftIvoToolAction(
  input: ToolInput,
) {
  const result = await runImmediateDraftTool(
    "welcome_document.draft",
    "welcome_document",
    input,
    (value) => createWelcomeDocFromAiAction(value),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = welcomePreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true, data: preview.data, message: "Welcome document draft created." }
        : { ok: false, error: "The welcome document draft response was invalid." };
    },
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data: documentRaw } = await supabase
        .from("welcome_documents")
        .select("id, title, intro, content, client_id, project_id")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const document = documentRaw as Record<string, unknown> | null;
      if (!document) return null;
      const [{ data: clientRaw }, { data: projectRaw }] = await Promise.all([
        document.client_id
          ? supabase
              .from("clients")
              .select("full_name, business_name, email, phone")
              .eq("id", String(document.client_id))
              .eq("user_id", userId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        document.project_id
          ? supabase
              .from("projects")
              .select("name")
              .eq("id", String(document.project_id))
              .eq("user_id", userId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      const client = clientRaw as Record<string, unknown> | null;
      const project = projectRaw as Record<string, unknown> | null;
      const preview = welcomePreviewSchema.safeParse({
        id: document.id,
        title: document.title,
        intro: document.intro ?? null,
        sections: parseSections(document.content as string | null),
        clientName: client?.business_name || client?.full_name || null,
        clientEmail: client?.email ?? null,
        clientPhone: client?.phone ?? null,
        projectName: project?.name ?? null,
      });
      return preview.success
        ? { ok: true, data: preview.data, message: "Welcome document draft created." }
        : null;
    },
  );
  if (!result.ok) return result;
  return {
    ...result,
    response: entityResponse("preview", "Welcome document draft ready for review.", {
      type: "entity_preview",
      entityType: "welcome_document",
      entityId: result.data.id,
      variant: "draft",
    }),
  };
}

export async function refineInvoiceIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  invoiceId: string;
  requestId: string;
  instruction: string;
}): Promise<InvoiceRefinementToolResult & { response?: IvoToolResponseDescriptor }> {
  const result = await runRefinementTool<InvoiceRefinementSuccess>(
    "invoice.refine",
    "invoice",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.invoiceId,
      requestId: input.requestId,
      instruction: input.instruction,
    },
    (invoiceId, instruction) => refineInvoiceFromAiAction({ invoiceId, instruction }),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = invoicePreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true, data: preview.data, message: "Invoice updated." }
        : { ok: false, error: "The refined invoice response was invalid." };
    },
    readInvoicePreview,
  );
  return withResponse(result, () =>
    entityResponse("preview", "Invoice updated.", {
      type: "entity_preview",
      entityType: "invoice",
      entityId: input.invoiceId,
      variant: "draft",
    }),
  );
}

export async function refineContractIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  contractId: string;
  requestId: string;
  instruction: string;
}): Promise<ContractRefinementToolResult & { response?: IvoToolResponseDescriptor }> {
  const result = await runRefinementTool<ContractRefinementSuccess>(
    "contract.refine",
    "contract",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.contractId,
      requestId: input.requestId,
      instruction: input.instruction,
    },
    (contractId, instruction) => refineContractFromAiAction({ contractId, instruction }),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = contractPreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true, data: preview.data, message: "Contract updated." }
        : { ok: false, error: "The refined contract response was invalid." };
    },
    readContractPreview,
  );
  return withResponse(result, () =>
    entityResponse(
      "preview",
      result.ok && result.data.kind === "proposal" ? "Proposal updated." : "Contract updated.",
      {
        type: "entity_preview",
        entityType: "contract",
        entityId: input.contractId,
        variant: "draft",
      },
    ),
  );
}

export async function refineWelcomeDocumentIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  welcomeDocId: string;
  requestId: string;
  instruction: string;
}): Promise<WelcomeRefinementToolResult & { response?: IvoToolResponseDescriptor }> {
  const result = await runRefinementTool<WelcomeRefinementSuccess>(
    "welcome_document.refine",
    "welcome_document",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.welcomeDocId,
      requestId: input.requestId,
      instruction: input.instruction,
    },
    (welcomeDocId, instruction) => refineWelcomeDocFromAiAction({ welcomeDocId, instruction }),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = welcomePreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true, data: preview.data, message: "Welcome document updated." }
        : { ok: false, error: "The refined welcome document response was invalid." };
    },
    readWelcomePreview,
  );
  return withResponse(result, () =>
    entityResponse("preview", "Welcome document updated.", {
      type: "entity_preview",
      entityType: "welcome_document",
      entityId: input.welcomeDocId,
      variant: "draft",
    }),
  );
}

async function readQuestionnaireRefinementPreview(
  questionnaireId: string,
  projectId: string,
  userId: string,
) {
  const supabase = await getServerSupabase();
  const [{ data: questionnaireRaw }, { data: projectRaw }] = await Promise.all([
    supabase
      .from("questionnaires")
      .select("id, title, description, questions")
      .eq("id", questionnaireId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("projects")
      .select("id, name, client_id")
      .eq("id", projectId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const questionnaire = questionnaireRaw as Record<string, unknown> | null;
  const project = projectRaw as Record<string, unknown> | null;
  if (!questionnaire || !project) return null;
  const { data: clientRaw } = project.client_id
    ? await supabase
        .from("clients")
        .select("full_name, business_name")
        .eq("id", String(project.client_id))
        .eq("user_id", userId)
        .maybeSingle()
    : { data: null };
  const client = clientRaw as Record<string, unknown> | null;
  const preview = questionnaireDraftPreviewSchema.safeParse({
    id: questionnaire.id,
    projectId: project.id,
    projectName: project.name,
    clientName: client?.business_name || client?.full_name || "the client",
    title: questionnaire.title,
    description: questionnaire.description ?? null,
    questions: questionnaire.questions,
  });
  return preview.success
    ? { ok: true as const, data: preview.data, message: "Questionnaire refinement completed." }
    : null;
}

export async function refineQuestionnaireIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  questionnaireId: string;
  projectId: string;
  requestId: string;
  instruction: string;
  originalHash: string;
  proposalHash: string;
  proposal: unknown;
}) {
  const parsed = z.object({
    conversationId: z.string().uuid(),
    runId: z.string().uuid().optional(),
    questionnaireId: z.string().uuid(),
    projectId: z.string().uuid(),
    requestId: z.string().uuid(),
    instruction: z.string().trim().min(2).max(2000),
    originalHash: z.string().regex(/^[a-f0-9]{64}$/),
    proposalHash: z.string().regex(/^[a-f0-9]{64}$/),
    proposal: questionnaireRevisionSchema,
  }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "The questionnaire refinement is invalid." };
  if (questionnaireRevisionHash(parsed.data.proposal) !== parsed.data.proposalHash) {
    return { ok: false as const, error: "The questionnaire preview changed before it could be applied." };
  }
  const result = await runRefinementTool(
    "questionnaire.refine",
    "questionnaire",
    {
      conversationId: parsed.data.conversationId,
      runId: parsed.data.runId,
      entityId: parsed.data.questionnaireId,
      requestId: parsed.data.requestId,
      contextId: parsed.data.projectId,
      instruction: parsed.data.instruction,
      proposalHash: parsed.data.proposalHash,
    },
    () => applyQuestionnaireRefinementFromAiAction({
      questionnaireId: parsed.data.questionnaireId,
      projectId: parsed.data.projectId,
      originalHash: parsed.data.originalHash,
      proposal: parsed.data.proposal,
    }),
    (value) => {
      const raw = value as { ok?: boolean; data?: unknown };
      if (!raw?.ok) return normalizeFailure(value);
      const preview = questionnaireDraftPreviewSchema.safeParse(raw.data);
      return preview.success
        ? { ok: true as const, data: preview.data, message: "Questionnaire changes applied." }
        : { ok: false as const, error: "The updated questionnaire was invalid." };
    },
    (entityId, userId) => readQuestionnaireRefinementPreview(entityId, parsed.data.projectId, userId),
  );
  if (!result.ok) return result;
  return {
    ...result,
    questionnaire: result.data,
    response: entityResponse("result", "Questionnaire changes applied.", {
      type: "entity_result",
      entityType: "questionnaire",
      entityId: result.data.id,
      contextId: result.data.projectId,
    }),
  };
}

export async function approveInvoiceIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  invoiceId: string;
}) {
  const result = await runApprovedStatusTool(
    "invoice.approve",
    "invoice",
    { conversationId: input.conversationId, runId: input.runId, entityId: input.invoiceId },
    (invoiceId) => approveInvoiceFromAiAction({ invoiceId }),
    async (invoiceId, userId) => {
      const supabase = await getServerSupabase();
      const { data: invoiceRaw } = await supabase
        .from("invoices")
        .select("id, invoice_number, currency, total_amount, due_date, status, client_id")
        .eq("id", invoiceId)
        .eq("user_id", userId)
        .maybeSingle();
      const invoice = invoiceRaw as Record<string, unknown> | null;
      if (!invoice) return null;
      const { data: clientRaw } = invoice.client_id
        ? await supabase
            .from("clients")
            .select("full_name, business_name, email, phone")
            .eq("id", String(invoice.client_id))
            .eq("user_id", userId)
            .maybeSingle()
        : { data: null };
      const client = clientRaw as Record<string, unknown> | null;
      return {
        ok: true as const,
        message: "Invoice approved and marked as sent.",
        data: {
          id: String(invoice.id),
          invoiceNumber: String(invoice.invoice_number),
          totalAmount: Number(invoice.total_amount) || 0,
          currency: String(invoice.currency),
          dueDate: String(invoice.due_date),
          status: String(invoice.status),
          clientName: client?.business_name || client?.full_name
            ? String(client?.business_name || client?.full_name)
            : null,
          clientEmail: client?.email ? String(client.email) : null,
          clientPhone: client?.phone ? String(client.phone) : null,
        },
      };
    },
  );
  return withResponse(result, () =>
    entityResponse("preview", "Invoice approved and ready for delivery.", {
      type: "entity_preview",
      entityType: "invoice",
      entityId: input.invoiceId,
      variant: "delivery",
    }),
  );
}

export async function emailInvoiceIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  invoiceId: string;
  requestId: string;
}) {
  const result = await runApprovedEmailTool(
    "invoice.email",
    "invoice",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.invoiceId,
      requestId: input.requestId,
    },
    (invoiceId, requestId) => emailInvoiceFromAiAction({ invoiceId, idempotencyKey: requestId }),
  );
  return withResponse(result, () => outcomeResponse("Done. Invoice emailed to the client."));
}

export async function remindInvoiceIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  invoiceId: string;
  requestId: string;
}) {
  const result = await runApprovedEmailTool(
    "invoice.remind_one",
    "invoice",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.invoiceId,
      requestId: input.requestId,
    },
    (invoiceId) => remindInvoiceFromAiAction({ invoiceId }),
  );
  return withResponse(result, () => outcomeResponse("Done. Payment reminder sent to the client."));
}

export async function emailContractIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  contractId: string;
  requestId: string;
}) {
  const result = await runApprovedEmailTool(
    "contract.email",
    "contract",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.contractId,
      requestId: input.requestId,
    },
    (contractId, requestId) => sendContractFromAiAction({ contractId, idempotencyKey: requestId }),
  );
  return withResponse(result, async () =>
    outcomeResponse(await describeContractDelivery(input.conversationId, input.contractId)),
  );
}

export async function emailProposalIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  proposalId: string;
  requestId: string;
}) {
  const result = await runApprovedEmailTool(
    "proposal.email",
    "proposal",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.proposalId,
      requestId: input.requestId,
    },
    (proposalId) => sendProposalFromAiAction({ proposalId }),
  );
  return withResponse(result, () => outcomeResponse("Done. Proposal emailed to the client."));
}

export async function sendProjectQuestionnaireIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  projectId: string;
  questionnaireId: string;
  requestId: string;
}) {
  const projectId = z.string().uuid().safeParse(input.projectId);
  if (!projectId.success) return { ok: false as const, error: "Invalid project." };
  const result = await runApprovedEmailTool(
    "questionnaire.send",
    "questionnaire",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.questionnaireId,
      requestId: input.requestId,
      contextId: projectId.data,
    },
    (questionnaireId, requestId) => sendProjectQuestionnaireFromAiAction({
      projectId: projectId.data,
      questionnaireId,
      requestId,
    }),
  );
  return withResponse(result, () => outcomeResponse(
    result.message ?? "Questionnaire delivery completed.",
  ));
}

export async function convertProposalToContractIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  proposalId: string;
}) {
  const result = await runApprovedStatusTool(
    "proposal.convert_contract",
    "proposal",
    { conversationId: input.conversationId, runId: input.runId, entityId: input.proposalId },
    (proposalId) => convertAcceptedProposalToContractFromAiAction({ proposalId }),
    async (proposalId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("contracts")
        .select("id")
        .eq("proposal_id", proposalId)
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      return data
        ? { ok: true as const, data: { id: String((data as { id: string }).id) } }
        : null;
    },
  );
  return withResponse(result, () => {
    const contractId = String((result as { data?: { id?: string } }).data?.id ?? "");
    return entityResponse("preview", "Contract draft created from the accepted proposal.", {
      type: "entity_preview",
      entityType: "contract",
      entityId: contractId,
      variant: "draft",
    });
  });
}

export async function convertProposalToProjectIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  proposalId: string;
}) {
  const result = await runApprovedStatusTool(
    "proposal.convert_project",
    "proposal",
    { conversationId: input.conversationId, runId: input.runId, entityId: input.proposalId },
    (proposalId) => convertAcceptedProposalToProjectFromAiAction({ proposalId }),
    async (proposalId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("projects")
        .select("id, name, description")
        .eq("proposal_id", proposalId)
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      const project = data as { id: string; name: string; description?: string | null } | null;
      return project
        ? { ok: true as const, data: { id: project.id, name: project.name, description: project.description ?? "" } }
        : null;
    },
  );
  return withResponse(result, () => {
    const projectId = String((result as { data?: { id?: string } }).data?.id ?? "");
    return entityResponse("result", "Project started from the accepted proposal.", {
      type: "entity_result",
      entityType: "project",
      entityId: projectId,
    });
  });
}

export async function createProjectPortalIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  projectId: string;
}) {
  const result = await runApprovedStatusTool(
    "portal.create_invite",
    "portal",
    { conversationId: input.conversationId, runId: input.runId, entityId: input.projectId },
    (projectId) => createProjectPortalFromAiAction({ projectId }),
    async (projectId, userId) => {
      const supabase = await getServerSupabase();
      const { data: projectRaw } = await supabase
        .from("projects")
        .select("client_id")
        .eq("id", projectId)
        .eq("user_id", userId)
        .maybeSingle();
      const clientId = (projectRaw as { client_id?: string | null } | null)?.client_id;
      if (!clientId) return null;
      const { data: portalRaw } = await supabase
        .from("portals")
        .select("id")
        .eq("owner_user_id", userId)
        .eq("client_id", clientId)
        .eq("status", "active")
        .is("deleted_at", null)
        .maybeSingle();
      const portalId = (portalRaw as { id?: string } | null)?.id;
      return portalId
        ? { ok: true as const, data: { portalId }, message: "Client portal already exists." }
        : null;
    },
    (completedResult) => {
      const portalId = String(
        (completedResult as { data?: { portalId?: string } }).data?.portalId ?? "",
      );
      return portalId ? { entityType: "portal" as const, entityId: portalId } : null;
    },
  );
  return withResponse(result, () => {
    const portalId = String((result as { data?: { portalId?: string } }).data?.portalId ?? "");
    const message = String(
      (result as { message?: string }).message
        ?? "Client portal created and its invitation was attempted.",
    );
    return entityResponse("result", message, {
      type: "entity_result",
      entityType: "portal",
      entityId: portalId,
    });
  });
}

/**
 * Builds contract delivery copy from the canonical record, so the panel never
 * has to infer proposal-vs-contract wording or the recipient from a preview it
 * may have been holding since before the document was edited.
 */
async function describeContractDelivery(conversationId: string, contractId: string) {
  const context = await requireOwnedContext(conversationId);
  if (!context) return "Contract sent to the client.";
  const { supabase, userId } = context;
  const { data } = await supabase
    .from("contracts")
    .select("kind, client_id")
    .eq("id", contractId)
    .eq("user_id", userId)
    .maybeSingle();
  const contract = data as { kind?: string | null; client_id?: string | null } | null;
  const label = contract?.kind === "proposal" ? "Proposal" : "Contract";
  if (!contract?.client_id) return `${label} sent to the client.`;
  const { data: clientRaw } = await supabase
    .from("clients")
    .select("email")
    .eq("id", contract.client_id)
    .eq("user_id", userId)
    .maybeSingle();
  const email = (clientRaw as { email?: string | null } | null)?.email;
  return `${label} sent to ${email || "the client"}.`;
}

export async function emailWelcomeDocumentIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  welcomeDocId: string;
  requestId: string;
}) {
  const result = await runApprovedEmailTool(
    "welcome_document.email",
    "welcome_document",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.welcomeDocId,
      requestId: input.requestId,
    },
    (welcomeDocId, requestId) => sendWelcomeDocFromAiAction({
      welcomeDocId,
      idempotencyKey: requestId,
    }),
  );
  return withResponse(result, () =>
    outcomeResponse("Done. Welcome document emailed to the client."),
  );
}

export async function markInvoicePaidIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  invoiceId: string;
}) {
  const result = await runApprovedStatusTool(
    "invoice.mark_paid",
    "invoice",
    { conversationId: input.conversationId, runId: input.runId, entityId: input.invoiceId },
    (invoiceId) => markInvoicePaidFromAiAction({ invoiceId }),
    async (invoiceId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("invoices")
        .select("id, status")
        .eq("id", invoiceId)
        .eq("user_id", userId)
        .maybeSingle();
      const invoice = data as { id: string; status: string } | null;
      return invoice?.status === "paid"
        ? { ok: true as const, data: { invoiceId: invoice.id } }
        : null;
    },
  );
  return withResponse(result, () => outcomeResponse("Invoice marked as paid."));
}

export async function publishWelcomeDocumentIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  welcomeDocId: string;
}) {
  const result = await runApprovedStatusTool(
    "welcome_document.publish",
    "welcome_document",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.welcomeDocId,
    },
    (welcomeDocId) => approveWelcomeDocFromAiAction({ welcomeDocId }),
    async (welcomeDocId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("welcome_documents")
        .select("id, status")
        .eq("id", welcomeDocId)
        .eq("user_id", userId)
        .maybeSingle();
      const document = data as { status: string } | null;
      return document?.status === "published"
        ? { ok: true as const, message: "Welcome document published." }
        : null;
    },
  );
  return withResponse(result, () =>
    entityResponse("preview", "Welcome document published and ready for delivery.", {
      type: "entity_preview",
      entityType: "welcome_document",
      entityId: input.welcomeDocId,
      variant: "delivery",
    }),
  );
}

export async function prepareInvoiceWhatsAppIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  invoiceId: string;
}) {
  const result = await runApprovedStatusTool(
    "invoice.whatsapp_prepare",
    "invoice",
    { conversationId: input.conversationId, runId: input.runId, entityId: input.invoiceId },
    (invoiceId) => invoiceWhatsappFromAiAction({ invoiceId }),
    async (invoiceId) => invoiceWhatsappFromAiAction({ invoiceId }),
  );
  return withResponse(result, () =>
    outcomeResponse("WhatsApp is open with the invoice link ready to send."),
  );
}

/**
 * Delivers an approved invoice over one or both channels.
 *
 * The panel used to run this sequence itself: email, check, then prepare the
 * WhatsApp share, then stitch the two outcome sentences together. That put a
 * domain ordering decision — the formal emailed record goes out before the
 * informal nudge — in the client, where a partial failure between the two steps
 * had no single owner. Sequencing and the merged outcome copy now live here.
 *
 * This composes the two audited tools rather than replacing them, so each
 * channel keeps its own ledger attempt and idempotency barrier. Opening the
 * WhatsApp window is still the caller's job; only the URL crosses back.
 */
export async function deliverInvoiceIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  invoiceId: string;
  channel: "email" | "whatsapp" | "both";
  requestId: string;
}): Promise<
  | { ok: true; whatsappUrl?: string; response: IvoToolResponseDescriptor }
  | { ok: false; error: string }
> {
  const outcomes: string[] = [];

  if (input.channel === "email" || input.channel === "both") {
    const emailed = await emailInvoiceIvoToolAction({
      conversationId: input.conversationId,
      runId: input.runId,
      invoiceId: input.invoiceId,
      requestId: input.requestId,
    });
    // A failed email stops the sequence. Opening WhatsApp after the client was
    // told the invoice went out would misreport what actually happened.
    if (!emailed.ok) return { ok: false, error: emailed.error };
    if (emailed.response) outcomes.push(emailed.response.content);
  }

  let whatsappUrl: string | undefined;
  if (input.channel === "whatsapp" || input.channel === "both") {
    const shared = await prepareInvoiceWhatsAppIvoToolAction({
      conversationId: input.conversationId,
      runId: input.runId,
      invoiceId: input.invoiceId,
    });
    if (!shared.ok) return { ok: false, error: shared.error };
    whatsappUrl = shared.data.url;
    if (shared.response) outcomes.push(shared.response.content);
  }

  return {
    ok: true,
    whatsappUrl,
    response: outcomeResponse(outcomes.join(" ") || "Invoice delivery completed."),
  };
}

export async function prepareContractWhatsAppIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  contractId: string;
}) {
  const result = await runApprovedStatusTool(
    "contract.whatsapp_prepare",
    "contract",
    { conversationId: input.conversationId, runId: input.runId, entityId: input.contractId },
    (contractId) => contractWhatsappFromAiAction({ contractId }),
    async (contractId) => contractWhatsappFromAiAction({ contractId }),
  );
  return withResponse(result, async () => {
    const label = await readContractLabel(input.conversationId, input.contractId);
    return outcomeResponse(`WhatsApp is open with the ${label} link ready to send.`);
  });
}

/** Resolves proposal-vs-contract wording from the canonical record. */
async function readContractLabel(conversationId: string, contractId: string) {
  const context = await requireOwnedContext(conversationId);
  if (!context) return "contract";
  const { data } = await context.supabase
    .from("contracts")
    .select("kind")
    .eq("id", contractId)
    .eq("user_id", context.userId)
    .maybeSingle();
  return (data as { kind?: string | null } | null)?.kind === "proposal" ? "proposal" : "contract";
}

export async function prepareWelcomeWhatsAppIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  welcomeDocId: string;
}) {
  const result = await runApprovedStatusTool(
    "welcome_document.whatsapp_prepare",
    "welcome_document",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      entityId: input.welcomeDocId,
    },
    (welcomeDocId) => welcomeDocWhatsappFromAiAction({ welcomeDocId }),
    async (welcomeDocId) => welcomeDocWhatsappFromAiAction({ welcomeDocId }),
  );
  return withResponse(result, () =>
    outcomeResponse("WhatsApp is open with the welcome document link ready to send."),
  );
}

export async function remindOverdueInvoicesIvoToolAction(input: {
  conversationId: string;
  runId?: string;
}) {
  const parsed = statusToolInputSchema.pick({ conversationId: true, runId: true }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "The reminder request is invalid." };
  const context = await requireOwnedContext(parsed.data.conversationId, parsed.data.runId);
  if (!context) return { ok: false as const, error: "This reminder action is no longer available." };
  const { supabase, userId } = context;
  const day = new Date().toISOString().slice(0, 10);
  const attemptKey = `invoice.remind_overdue:${day}`;

  const { data: existingRaw } = await supabase
    .from("ivo_action_attempts")
    .select("id, status, output_summary")
    .eq("user_id", userId)
    .eq("idempotency_key", attemptKey)
    .maybeSingle();
  const existing = existingRaw as { id: string; status: string; output_summary: Json } | null;
  if (existing?.status === "succeeded") {
    const output = existing.output_summary && typeof existing.output_summary === "object"
      && !Array.isArray(existing.output_summary)
      ? existing.output_summary
      : {};
    return {
      ok: true as const,
      data: {
        sent: Number(output.sent ?? 0),
        skipped: Number(output.skipped ?? 0),
        total: Number(output.total ?? 0),
        amount: 0,
      },
    };
  }
  if (existing?.status === "executing") {
    return { ok: false as const, error: "Overdue reminders are already being processed." };
  }

  let attemptId: string | null = null;
  if (existing?.status === "failed") {
    const { data } = await supabase
      .from("ivo_action_attempts")
      .update({ status: "executing", error_code: null } as never)
      .eq("id", existing.id)
      .eq("user_id", userId)
      .eq("status", "failed")
      .select("id")
      .maybeSingle();
    attemptId = (data as { id?: string } | null)?.id ?? null;
  } else {
    const { data, error } = await supabase
      .from("ivo_action_attempts")
      .insert({
        conversation_id: parsed.data.conversationId,
        run_id: parsed.data.runId ?? null,
        user_id: userId,
        tool_key: "invoice.remind_overdue",
        idempotency_key: attemptKey,
        approval_state: ivoToolApprovalState("invoice.remind_overdue"),
        status: "executing",
        input_summary: { policy: ivoToolPolicy("invoice.remind_overdue"), day },
        entity_type: "invoice",
      } as never)
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") {
      return { ok: false as const, error: "Overdue reminders are already being processed." };
    }
    if (error) log.warn("ivo.tool.bulk_reminder_claim_failed", { code: error.code });
    attemptId = (data as { id?: string } | null)?.id ?? null;
  }
  if (!attemptId) return { ok: false as const, error: "Ivo couldn't safely start reminders." };

  try {
    const result = await remindOverdueInvoicesFromAiAction();
    await supabase
      .from("ivo_action_attempts")
      .update({
        status: result.ok ? "succeeded" : "failed",
        error_code: result.ok ? null : "DELIVERY_FAILED",
        output_summary: result.ok
          ? {
              sent: result.data.sent,
              skipped: result.data.skipped,
              total: result.data.total,
            }
          : {},
      } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    return result;
  } catch (error) {
    await supabase
      .from("ivo_action_attempts")
      .update({ status: "failed", error_code: "DELIVERY_RUNTIME_ERROR" } as never)
      .eq("id", attemptId)
      .eq("user_id", userId);
    log.warn("ivo.tool.bulk_reminder_failed", {
      error: error instanceof Error ? error.message : "unknown",
      entity: { type: "ivo_action_attempt", id: attemptId },
    });
    return { ok: false as const, error: "Ivo couldn't send overdue reminders." };
  }
}

export async function forwardToSupportIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  requestId: string;
  message: string;
  page?: string;
}) {
  const details = z.object({
    message: z.string().trim().min(1).max(8000),
    page: z.string().max(500).optional(),
  }).safeParse({ message: input.message, page: input.page });
  if (!details.success) return { ok: false as const, error: "The support request is invalid." };
  const subject = details.data.message.slice(0, 180);
  return runExplicitCreationTool(
    "support.forward",
    "support_ticket",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      requestId: input.requestId,
    },
    { message: details.data.message, page: details.data.page ?? "" },
    {
      messageLength: details.data.message.length,
      hasPage: Boolean(details.data.page),
      category: "how-to",
    },
    () => createTicketAction({
      category: "how-to",
      subject,
      message: details.data.message,
      channel: "chat",
      page: details.data.page,
    }),
    (result) => result.ticketId ?? null,
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("support_tickets")
        .select("id")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const ticket = data as { id?: string } | null;
      return ticket?.id ? { ok: true, ticketId: ticket.id } : null;
    },
  );
}

export async function saveWelcomeTemplateIvoToolAction(input: {
  conversationId: string;
  runId?: string;
  requestId: string;
  welcomeDocId: string;
  title: string;
}) {
  const details = z.object({
    welcomeDocId: z.string().uuid(),
    title: z.string().trim().min(1).max(120),
  }).safeParse({ welcomeDocId: input.welcomeDocId, title: input.title });
  if (!details.success) return { ok: false as const, error: "The template request is invalid." };
  const result = await runExplicitCreationTool(
    "welcome_document.save_template",
    "welcome_document_template",
    {
      conversationId: input.conversationId,
      runId: input.runId,
      requestId: input.requestId,
    },
    { welcomeDocId: details.data.welcomeDocId, title: details.data.title },
    {
      sourceEntityType: "welcome_document",
      titleLength: details.data.title.length,
    },
    () => saveAsTemplateAction({
      id: details.data.welcomeDocId,
      templateTitle: details.data.title,
    }),
    (result) => result.ok ? result.data?.id ?? null : null,
    async (entityId, userId) => {
      const supabase = await getServerSupabase();
      const { data } = await supabase
        .from("welcome_document_templates")
        .select("id")
        .eq("id", entityId)
        .eq("user_id", userId)
        .maybeSingle();
      const template = data as { id?: string } | null;
      return template?.id
        ? { ok: true, data: { id: template.id }, message: "Template already saved." }
        : null;
    },
  );
  return withResponse(result, () =>
    outcomeResponse(
      "Saved as a reusable template — you'll see it next time you create a welcome document.",
    ),
  );
}

export async function sendPreparedActionIvoToolAction(
  input: z.input<typeof preparedActionToolInputSchema>,
) {
  return runPreparedActionTool(
    "prepared_action.send",
    input,
    "approved",
    (actionId) => approveAndSendPreparedActionAction({ id: actionId }),
  );
}

export async function updatePreparedActionIvoToolAction(
  input: z.input<typeof preparedActionUpdateToolInputSchema>,
) {
  return runPreparedActionUpdateTool("prepared_action.update", input);
}

export async function dismissPreparedActionIvoToolAction(
  input: z.input<typeof preparedActionToolInputSchema>,
) {
  return runPreparedActionTool(
    "prepared_action.dismiss",
    input,
    "dismissed",
    (actionId) => resolveIvoPreparedActionAction({ id: actionId, resolution: "dismissed" }),
  );
}

export async function rejectIvoToolAction(input: z.input<typeof rejectToolSchema>) {
  const parsed = rejectToolSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid Ivo action." };
  const context = await requireOwnedContext(parsed.data.conversationId);
  if (!context) return { ok: false as const, error: "This Ivo action is no longer available." };

  const { error } = await context.supabase
    .from("ivo_action_attempts")
    .update({ approval_state: "rejected", status: "cancelled" } as never)
    .eq("conversation_id", parsed.data.conversationId)
    .eq("user_id", context.userId)
    .eq("idempotency_key", parsed.data.idempotencyKey)
    .eq("status", "proposed");
  if (error) {
    log.warn("ivo.tool.rejection_save_failed", { code: error.code });
    return { ok: false as const, error: "Ivo couldn't save that cancellation." };
  }
  return { ok: true as const };
}

// ---------------------------------------------------------------------------
// Track 4.2 — get-paid & compliance actions. Every one is approval-gated:
// Ivo prepares a card (money-actions.ts), the user approves it, and only
// then does the matching branch below run through runApprovedStatusTool.
// ---------------------------------------------------------------------------

const moneyRunSchema = z.object({
  conversationId: z.string().uuid(),
  runId: z.string().uuid().optional(),
  approvalId: z.string().uuid(),
  request: moneyActionRequestSchema,
});

async function whatsappReminderUrl(invoiceId: string): Promise<string | null> {
  const db = asOrgClient(await getServerSupabase());
  const { data } = await db
    .from("invoices")
    .select("id, user_id, client_id, invoice_number, status, currency, due_date, total_amount, payment_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount")
    .eq("id", invoiceId)
    .maybeSingle();
  const inv = data as (Record<string, unknown> & { id: string; user_id: string; client_id: string | null; invoice_number: string; status: string; currency: string; due_date: string | null }) | null;
  if (!inv || !inv.due_date || !["sent", "viewed", "overdue", "partially_paid"].includes(inv.status)) return null;
  const payable = settlementFromSummary(inv as never).payableNow;
  if (payable <= 0) return null;
  const token = await ensureInvoicePublicToken(inv.id);
  if (!token) return null;
  const admin = getAdminSupabase();
  const [{ data: client }, { data: seller }] = await Promise.all([
    inv.client_id ? db.from("clients").select("full_name, phone").eq("id", inv.client_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("user_profiles").select("business_name, full_name").eq("id", inv.user_id).maybeSingle(),
  ]);
  const c = client as { full_name?: string | null; phone?: string | null } | null;
  const s = seller as { business_name?: string | null; full_name?: string | null } | null;
  const today = istDateOf();
  return whatsappLink(
    c?.phone ?? null,
    whatsappReminderText({
      clientName: c?.full_name ?? "there",
      senderName: s?.business_name || s?.full_name || "",
      invoiceNumber: inv.invoice_number,
      amountFormatted: formatCurrencyAmount(payable, inv.currency),
      dueDate: inv.due_date,
      daysFromDue: daysFromDue(inv.due_date, today),
      payUrl: getInvoiceShareUrl(token),
    }),
  );
}

function toOk(r: { ok: boolean; error?: string }): { ok: true } | { ok: false; error: string } {
  return r.ok ? { ok: true } : { ok: false, error: r.error ?? "That didn't work." };
}

function claimForm(claimId: string, extra: Record<string, string> = {}) {
  const fd = new FormData();
  fd.set("claimId", claimId);
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
}

export async function runMoneyActionIvoToolAction(input: z.input<typeof moneyRunSchema>) {
  const parsed = moneyRunSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "That approval is no longer valid. Ask Ivo again." };
  const { conversationId, runId, approvalId, request } = parsed.data;
  const { action, entityId, params } = request;
  const base = { conversationId, runId, entityId, approvalId };
  const claimStatus = async (id: string, want: string) => {
    const { data } = await asOrgClient(await getServerSupabase()).from("payment_claims").select("status").eq("id", id).maybeSingle();
    return (data as { status?: string } | null)?.status === want ? { ok: true as const } : null;
  };
  const invoicePaused = async (id: string, want: boolean) => {
    const { data } = await asOrgClient(await getServerSupabase()).from("invoices").select("reminders_paused").eq("id", id).maybeSingle();
    return Boolean((data as { reminders_paused?: boolean } | null)?.reminders_paused) === want ? { ok: true as const } : null;
  };
  const clientPaused = async (id: string, want: boolean) => {
    const { data } = await asOrgClient(await getServerSupabase()).from("clients").select("reminders_paused").eq("id", id).maybeSingle();
    return Boolean((data as { reminders_paused?: boolean } | null)?.reminders_paused) === want ? { ok: true as const } : null;
  };

  switch (action) {
    case "payment_claim.confirm": {
      const result = await runApprovedStatusTool(
        "payment_claim.confirm",
        "payment_claim",
        base,
        async (id) => {
          const r = await confirmPaymentClaimAction(undefined, claimForm(id));
          return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
        },
        (id) => claimStatus(id, "confirmed"),
      );
      return withResponse(result, () => outcomeResponse("Payment confirmed and recorded. A receipt was issued."));
    }
    case "payment_claim.reject": {
      const result = await runApprovedStatusTool(
        "payment_claim.reject",
        "payment_claim",
        base,
        async (id) => {
          const r = await rejectPaymentClaimAction(
            undefined,
            claimForm(id, { notifyClient: "false", ...(params.reason ? { reason: params.reason } : {}) }),
          );
          return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
        },
        (id) => claimStatus(id, "rejected"),
      );
      return withResponse(result, () => outcomeResponse("Payment report rejected. Reminders can resume."));
    }
    case "milestone.invoice": {
      let message = "Invoice created and emailed to the client.";
      const result = await runApprovedStatusTool(
        "milestone.invoice",
        "payment_milestone",
        base,
        async (id) => {
          const r = await raiseMilestoneInvoiceAction(id);
          if (r.ok) message = r.message;
          return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
        },
        async (id) => {
          const { data } = await asOrgClient(await getServerSupabase()).from("payment_milestones").select("status, invoice_id").eq("id", id).maybeSingle();
          const m = data as { status?: string; invoice_id?: string | null } | null;
          return m?.status === "invoiced" && m.invoice_id ? { ok: true as const } : null;
        },
      );
      return withResponse(result, () => outcomeResponse(message));
    }
    case "invoice.reminders_pause":
    case "invoice.reminders_resume": {
      const pause = action === "invoice.reminders_pause";
      const result = pause
        ? await runApprovedStatusTool("invoice.reminders_pause", "invoice", base, async (id) => toOk(await setInvoiceRemindersPausedAction(id, true)), (id) => invoicePaused(id, true))
        : await runApprovedStatusTool("invoice.reminders_resume", "invoice", base, async (id) => toOk(await setInvoiceRemindersPausedAction(id, false)), (id) => invoicePaused(id, false));
      return withResponse(result, () => outcomeResponse(pause ? "Reminders paused for this invoice." : "Reminders are back on for this invoice."));
    }
    case "client.reminders_pause":
    case "client.reminders_resume": {
      const pause = action === "client.reminders_pause";
      const result = pause
        ? await runApprovedStatusTool("client.reminders_pause", "client", base, async (id) => toOk(await setClientRemindersPausedAction(id, true)), (id) => clientPaused(id, true))
        : await runApprovedStatusTool("client.reminders_resume", "client", base, async (id) => toOk(await setClientRemindersPausedAction(id, false)), (id) => clientPaused(id, false));
      return withResponse(result, () => outcomeResponse(pause ? "Reminders paused for this client." : "Reminders are back on for this client."));
    }
    case "credit_note.issue": {
      const startedAt = new Date(Date.now() - 1000).toISOString();
      let number = "";
      const result = await runApprovedStatusTool(
        "credit_note.issue",
        "invoice",
        base,
        async (id) => {
          const fd = new FormData();
          fd.set("invoiceId", id);
          fd.set("mode", params.creditMode ?? (params.creditTaxableAmount ? "partial" : "full"));
          if (params.creditTaxableAmount) fd.set("taxableAmount", String(params.creditTaxableAmount));
          if (params.creditReason) fd.set("reason", params.creditReason);
          if (params.reason) fd.set("reasonNote", params.reason);
          const r = await issueCreditNoteAction(undefined, fd);
          if (r.ok) number = (r as { number?: string }).number ?? "";
          return r.ok ? { ok: true as const } : { ok: false as const, error: (r as { error?: string }).error ?? "Couldn't issue the credit note." };
        },
        async (id) => {
          const { data } = await asOrgClient(await getServerSupabase())
            .from("credit_notes")
            .select("id")
            .eq("invoice_id", id)
            .gte("created_at", startedAt)
            .limit(1);
          return (data as unknown[] | null)?.length ? { ok: true as const } : null;
        },
      );
      return withResponse(result, () => outcomeResponse(number ? `Credit note ${number} issued.` : "Credit note issued."));
    }
    case "invoice.whatsapp_reminder": {
      let url: string | null = null;
      const result = await runApprovedStatusTool(
        "invoice.whatsapp_reminder",
        "invoice",
        base,
        async (id) => {
          url = await whatsappReminderUrl(id);
          if (!url) return { ok: false as const, error: "This invoice has nothing left to pay, or its link couldn't be made." };
          await logWhatsappReminderAction(id);
          return { ok: true as const };
        },
        async (id) => {
          url = url ?? (await whatsappReminderUrl(id));
          return url ? { ok: true as const } : null;
        },
      );
      const withUrl = result.ok ? { ...result, data: { url } } : result;
      return withResponse(withUrl, () => outcomeResponse("WhatsApp is open with the reminder ready — press send there."));
    }
  }
}
