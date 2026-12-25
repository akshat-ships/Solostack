import { notFound } from "next/navigation";
import {
  identity,
  listDeals,
  checkDraft,
  confirmHistory,
  append,
  insertBalances,
  dealReviewRole,
  reviewDealReply,
  listPlans,
  listRuns,
  changeRun,
  savePlan,
} from "@/features/deals/server";
import { z } from "zod";
import { referencedClients } from "@/features/deals/connections";
import { upcoming, clientLinks } from "@/features/deals/native-server";

import { isoquantReady } from "@/features/deals/isoquant";
import { DealDesk } from "@/features/deals/desk";
import type { Plan, SavedPlan } from "@/features/deals/case-plan";
import type { AskId } from "@/features/deals/autopilot";
import type { RunSettings } from "@/features/deals/run-store";
import type { ReviewRequest } from "@/features/deals/reply";
import type { Entry, RecordSet } from "@/features/deals/model";
import { istDateOf } from "@/features/compliance/msme/claim";

export async function DealWorkspace({
  mode,
  searchParams,
}: {
  mode: import("./sections").DeskMode;
  searchParams: Promise<{ client?: string }>;
}) {
  const scope = await identity();
  if (!scope) notFound();
  const [records, invoices, plans, runs] = await Promise.all([
    listDeals(scope).catch(() => null),
    upcoming(scope.organization_id).catch(() => null),
    listPlans(scope).catch(() => null),
    listRuns(scope).catch(() => null),
  ]);
  if (!records)
    return (
      <section role="alert">
        <h1 className="text-2xl font-semibold">Deals unavailable</h1>
        <p>
          We couldn’t load your full deal history. Reload or ask your workspace administrator to check
          the database setup.
        </p>
      </section>
    );
  const rawClient = (await searchParams).client;
  const origin = z.string().uuid().safeParse(rawClient);
  const ids = referencedClients(records.records);
  if (origin.success) ids.push(origin.data);
  const clients = await clientLinks(scope.organization_id, ids).catch(() => []);
  const fromClient = origin.success ? clients.find((c) => c.id === origin.data) : undefined;
  if (rawClient !== undefined && !fromClient) notFound();
  async function readBack(day: string) {
    "use server";
    return confirmHistory(scope!, day).catch(() => null);
  }
  async function verifyCopy(id: string, revision: number, day: string) {
    "use server";
    return checkDraft(scope!, id, revision, day).catch(() => false);
  }
  // Capture only the server-rendered warning state in the action, never the invoice list.
  const invoiceWarningShown = invoices === null;
  async function save(id: string, revision: number, entry: Entry) {
    "use server";
    return append(scope!, id, revision, entry, invoiceWarningShown).catch(() => false);
  }
  async function importRows(rows: RecordSet[]) {
    "use server";
    return insertBalances(scope!, rows).catch(() => false);
  }
  async function review(request: ReviewRequest) {
    "use server";
    return reviewDealReply(scope!, request);
  }
  async function storePlan(id: string, revision: number, plan: Plan, status: SavedPlan["status"]) {
    "use server";
    return savePlan(scope!, id, revision, plan, status).catch(() => null);
  }
  async function startRun(id: string, settings: RunSettings) {
    "use server";
    return changeRun(scope!, id, { do: "start", settings }).catch(() => null);
  }
  async function stopRun(id: string) {
    "use server";
    return changeRun(scope!, id, { do: "stop" }).catch(() => null);
  }
  async function answerRun(id: string, ask: AskId, text: string) {
    "use server";
    return changeRun(scope!, id, { do: "answer", ask, text }).catch(() => null);
  }
  return (
    <DealDesk
      mode={mode}
      key={mode + scope.organization_id + scope.actor_id + (fromClient?.id ?? "")}
      clients={clients}
      fromClient={fromClient}
      initial={records.records}
      incomplete={records.incomplete}
      today={istDateOf()}
      invoices={invoices}
      importRows={importRows}
      readBack={readBack}
      verifyCopy={verifyCopy}
      save={save}
      plans={plans}
      savePlan={storePlan}
      runs={runs}
      runActions={{ start: startRun, stop: stopRun, answer: answerRun }}
      reader={isoquantReady()}
      review={!records.incomplete && (await dealReviewRole(scope)) ? review : undefined}
    />
  );
}
