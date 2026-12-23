import "server-only";

import { checkScheduledThreads, mailboxConfig, mailboxService } from "./collectant-mailbox";
import { syncGmailThread, type ResolveGmailThread } from "./collectant-gmail";
import { importCases } from "./collectant-import";
import { caseEffort, loadPerformance } from "./collectant-performance";
import { brevoEvidence, brevoRoute, brevoSubmission, pendingDispatch } from "./collectant-brevo";
import { submitApprovedEmail, reconcileDispatch, type DispatchProvider } from "./collectant-dispatch";
import { recordEmailOutcome } from "./collectant-email-outcome";
import { approveCombined, previewCombined, checkContact, approveContact, type ContactToken } from "./collectant-contact-review";
import type { CaseTarget } from "./collectant-dashboard";
import type { DraftReview } from "./collectant-draft";
import { payerStrategy } from "./collectant-strategy";
import { composeDraft, readDraft, reviewDraft } from "./collectant-draft";
import { getCurrentUser } from "@/features/auth/server";
import { istDateOf } from "@/features/compliance/msme/claim";
import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { canAccessPilot } from "./pilot-access";
import { createCollectantService } from "./collectant-service";
import { listCollectantCases, postgresCollectantRepository, runCollectantReviews, type ReviewRpc } from "./collectant-postgres";

// The candidate RPC isn't in generated production types. This adapter is the
// only privilege boundary. Never expose raw RPC input as a server action.
const rpc: ReviewRpc = async input => {
  const { data, error } = await getAdminSupabase().rpc("collectant_review_v1" as never, { p_input: input } as never);
  if (error) throw new Error("Collectant storage unavailable.");
  return data;
};

export async function collectantScope() {
  const [user, organizationId, role] = await Promise.all([getCurrentUser(), getCurrentOrganizationId(), getCurrentOrgRole()]);
  if (!user || !organizationId || !role || !canAccessPilot(organizationId, role, process.env.STACKIVO_COLLECTANT_SERVER_ORG_IDS)) {
    throw new Error("Collectant case unavailable.");
  }
  return { organizationId, actorId: user.id, role };
}

export const serverCollectant = createCollectantService(postgresCollectantRepository(rpc), collectantScope, () => istDateOf());

export async function collectantInbox() {
  const { organizationId: org, actorId: actor } = await collectantScope();
  const plans = await rpc({ op: "inbox", org, actor });
  if (!Array.isArray(plans)) throw new Error("Invalid review queue");
  return plans;
}

export async function reviewEnabledWorkspaces() {
  const day = istDateOf();
  const orgs = new Set(process.env.STACKIVO_COLLECTANT_SERVER_ORG_IDS?.split(",").map(s => s.trim()).filter(Boolean));
  const totals = { threadsChecked: 0, repliesAdded: 0, reviewed: 0, superseded: 0, failed: 0 };
  for (const org of orgs) {
    try {
      if (mailboxEnabled(org, "member")) {
        const batch = await checkScheduledThreads(rpc, org, day);
        totals.threadsChecked += batch.checked;
        totals.repliesAdded += batch.added;
        totals.failed += batch.failed;
      }
    } catch {
      totals.failed++;
    }
    try {
      const result = await runCollectantReviews(rpc, org, day);
      totals.reviewed += result.reviewed;
      totals.superseded += result.superseded;
      totals.failed += result.failed;
    } catch {
      totals.failed++;
    }
  }
  return totals;
}

export async function collectantCasePage(after: string | null) {
  return listCollectantCases(rpc, await collectantScope(), after);
}

export async function dashboardDraft(state: import("./collectant-workflow").CollectantCase, day: string) {
  return readDraft(rpc, await collectantScope(), state, day);
}

export async function saveDashboardDraft(target: CaseTarget, raw: unknown) {
  return reviewDraft(rpc, await collectantScope(), target, istDateOf(), raw);
}

export async function dashboardContact(target: CaseTarget, draft: DraftReview) {
  return (draft.approved ? checkContact : previewCombined)(rpc, await collectantScope(), target, draft);
}

export async function saveDashboardCombined(target: CaseTarget, input: unknown, token: ContactToken) {
  return approveCombined(rpc, await collectantScope(), target, istDateOf(), input, token);
}

export async function saveDashboardContact(target: CaseTarget, token: ContactToken) {
  return approveContact(rpc, await collectantScope(), target, istDateOf(), token);
}

// Server integrations supply the provider. Neither the dashboard nor cron submits mail.
export async function submitCollectantEmail(target: CaseTarget, approval: ContactToken, provider?: Pick<DispatchProvider, "submit">) {
  const scope = await collectantScope();
  if (!canAccessPilot(scope.organizationId, scope.role, process.env.STACKIVO_COLLECTANT_DISPATCH_ORG_IDS))
    throw new Error("Dispatch disabled");
  if (!provider) {
    const route = brevoRoute(target);
    if (!route) throw new Error("Missing test route");
    const { data, error } = await getAdminSupabase().from("email_suppressions").select("reason")
      .eq("email", route.recipient.trim().toLowerCase()).maybeSingle();
    if (error || data) throw new Error("Recipient unavailable");
    provider = brevoSubmission(route);
  }
  return submitApprovedEmail(rpc, scope, target, approval, provider, async sent => {
    const mailbox = await collectantMailbox(target);
    const box = await mailbox.status();
    if (!box) throw new Error("Mailbox required");
    const { pending } = await mailbox.sync(target, box.version, sent);
    return { pending, version: box.version };
  });
}

export async function dashboardDispatch(target: CaseTarget, check = false) {
  const scope = await collectantScope();
  if (scope.organizationId !== target.organizationId || scope.actorId !== target.actorId || target.day !== istDateOf())
    throw new Error("Review session changed");
  const pending = await pendingDispatch(rpc, target);
  if (!pending) return null;
  const route = brevoRoute(target);
  const current = pending.mine && pending.day === target.day && pending.revision === target.revision;
  if (check) {
    if (!current || !route) throw new Error("Manual investigation required");
    await reconcileDispatch(rpc, scope, target, await brevoEvidence(route, pending));
    return null;
  }
  return { accepted: pending.accepted, mine: pending.mine, day: pending.day, canCheck: current && !!route };
}

// Keep lookup available when new submissions are disabled.
export async function checkCollectantDispatch(target: CaseTarget, provider: Pick<DispatchProvider, "lookup" | "receipt">) {
  return reconcileDispatch(rpc, await collectantScope(), target, provider);
}

// Internal only. A trusted integration resolves the record in the current workspace.
export async function reconcileCollectantEmail(target: CaseTarget, messageId: string,
  resolve: (organizationId: string, messageId: string) => Promise<unknown>) {
  return recordEmailOutcome(rpc, await collectantScope(), target, istDateOf(), messageId, resolve);
}

export async function dashboardStrategy(state: import("./collectant-workflow").CollectantCase, day: string) {
  const scope = await collectantScope();
  const strategy = await payerStrategy(rpc, scope, state, day);
  if (!strategy) return null;
  const alternative = strategy.question ? composeDraft(state, day, scope.organizationId, strategy.question)?.body : null;
  return { ...strategy, alternative };
}

export async function dashboardEffort(target: CaseTarget, input?: unknown) {
  return caseEffort(rpc, await collectantScope(), target, istDateOf(), input);
}

export async function dashboardPerformance(today: string) {
  return loadPerformance(rpc, await collectantScope(), today);
}

export async function dashboardImport(target: Parameters<typeof importCases>[2], csv: unknown, selection?: unknown) {
  return importCases(rpc, await collectantScope(), target, istDateOf(), csv, selection);
}

// Server integration only. No dashboard input supplies mailbox bindings or tokens.
export async function syncCaseGmail(caseId: string, resolve: ResolveGmailThread) {
  return syncGmailThread(rpc, await collectantScope(), caseId, resolve);
}

export function mailboxEnabled(org: string, role: string) {
  return canAccessPilot(org, role, process.env.STACKIVO_COLLECTANT_GMAIL_ORG_IDS) && !!mailboxConfig();
}

export async function collectantMailbox(target?: CaseTarget) {
  const scope = await collectantScope();
  if (!mailboxEnabled(scope.organizationId, scope.role) || (target && (scope.actorId !== target.actorId ||
    scope.organizationId !== target.organizationId || target.day !== istDateOf()))) throw new Error("Mailbox unavailable");
  return mailboxService(rpc, scope);
}
