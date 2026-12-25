import "server-only";
import type { Plan, SavedPlan } from "./case-plan";
import { clientLinks } from "./native-server";
import { readPlans, writePlan } from "./plan-store";
import {
  canCopyDraft,
  matchesScope,
  readWorkspace,
  writeDeal,
  writeBalances,
  type Scope,
  type DealDb,
} from "./repository";
import { getCurrentUser } from "@/features/auth/server";
import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { getServerSupabase } from "@/lib/supabase/server";
import { istDateOf } from "@/features/compliance/msme/claim";
import type { Entry } from "./model";
import { approvedReviewRole, reviewPrivateReply } from "./reply-review";
import { collectionPreviewLimit } from "@/lib/rate-limit";
import type { ReviewRequest } from "./reply";

export async function identity() {
  const [user, org, role] = await Promise.all([
    getCurrentUser(),
    getCurrentOrganizationId(),
    getCurrentOrgRole(),
  ]);
  return user && org && role && ["owner", "admin", "member"].includes(role)
    ? { actor_id: user.id, organization_id: org }
    : null;
}
async function database() {
  return (await getServerSupabase()) as unknown as DealDb;
}
export async function listDeals(scope: Scope) {
  return readWorkspace(await database(), scope, istDateOf());
}
export async function confirmHistory(scope: Scope, day: string) {
  const current = await identity();
  if (!matchesScope(scope, current) || day !== istDateOf()) return null;
  const history = await listDeals(current);
  return history.incomplete || day !== istDateOf() ? null : history.records;
}
export async function checkDraft(scope: Scope, id: string, revision: number, day: string) {
  const current = await identity();
  if (!matchesScope(scope, current) || day !== istDateOf()) return false;
  return (
    (await canCopyDraft(await database(), current, id, revision, day, clientLinks)) &&
    day === istDateOf()
  );
}
export async function append(
  scope: Scope,
  id: string,
  revision: number,
  input: Entry,
  invoiceWarningShown: boolean,
) {
  const current = await identity();
  if (!matchesScope(scope, current)) return false;
  return writeDeal(
    await database(),
    current,
    id,
    revision,
    input,
    istDateOf(),
    clientLinks,
    invoiceWarningShown,
  );
}

export async function dealReviewRole(scope: Scope) {
  return approvedReviewRole(scope, await getCurrentOrgRole());
}

export async function reviewDealReply(scope: Scope, raw: ReviewRequest) {
  return reviewPrivateReply(scope, raw, {
    identity,
    database,
    role: getCurrentOrgRole,
    today: istDateOf,
    limit: async (actor, org) => (await collectionPreviewLimit(actor, org)).ok,
  });
}

export async function insertBalances(scope: Scope, raw: unknown) {
  const current = await identity();
  if (!matchesScope(scope, current)) return false;
  return writeBalances(await database(), current, raw, istDateOf());
}

export async function listPlans(scope: Scope) {
  return readPlans(await database(), scope);
}

export async function savePlan(
  scope: Scope,
  id: string,
  revision: number,
  plan: Plan,
  status: SavedPlan["status"],
) {
  const current = await identity();
  if (!matchesScope(scope, current)) return null;
  return writePlan(await database(), current, id, revision, plan, status);
}
