import "server-only";

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { approveCombined, previewCombined, approveContact, checkContact, publishReviewSources } from "./collectant-contact-review";
import { readDraft, reviewDraft } from "./collectant-draft";
import { recordEmailOutcome } from "./collectant-email-outcome";
import { appendEvidenceJournal } from "./collectant-evidence-journal";
import { loadPerformance } from "./collectant-performance";
import { postgresCollectantRepository, runCollectantReviews, type ReviewRpc } from "./collectant-postgres";
import { createCollectantService } from "./collectant-service";
import { cashReceived, nextCollectantTask, remainingCash, type CollectantCase } from "./collectant-workflow";

const org = "10000000-0000-4000-8000-000000000001", actor = "20000000-0000-4000-8000-000000000001";
const scope = { organizationId: org, actorId: actor, role: "member" };
const date = (offset: number) => new Date(Date.UTC(2026, 0, 1 + offset)).toISOString().slice(0, 10);
const full = 3500000;
type Event = { day: number } & (
  | { kind: "receipt" | "refusal"; amount: number }
  | { kind: "promise"; until: number }
  | { kind: "claim" | "objection" | "dispute" | "upstream" | "refer" | "close" | "pause" }
);
type Scenario = { name: string; events: Event[]; bounce?: boolean; expected: number[] };
const paid = (day: number, amount = full): Event => ({ day, kind: "receipt", amount });
const scenarios: Scenario[] = [
  { name: "Immediate settlement", events: [paid(0)], expected: [] },
  { name: "Promise kept", events: [{ day: 1, kind: "promise", until: 10 }, paid(10)], expected: [0] },
  { name: "Promise elapsed", events: [{ day: 1, kind: "promise", until: 5 }, paid(21)], expected: [0, 6] },
  { name: "Split payment", events: [paid(2, 1000000), paid(40, 2500000)], expected: [0, 3, 6] },
  { name: "Silence", events: [], expected: [0, 3, 6] },
  { name: "Full refusal", events: [{ day: 1, kind: "refusal", amount: full }, { day: 4, kind: "refer" }], expected: [0] },
  { name: "Partial refusal", events: [{ day: 1, kind: "refusal", amount: 1500000 }, paid(8, 2000000)], expected: [0] },
  { name: "Unverified transfer", events: [{ day: 1, kind: "claim" }], expected: [0] },
  { name: "Contact objection", events: [{ day: 1, kind: "objection" }], expected: [0] },
  { name: "Contested work", events: [{ day: 1, kind: "dispute" }, { day: 15, kind: "close" }], expected: [0] },
  { name: "Invalid address", events: [], bounce: true, expected: [0] },
  { name: "Agency funding only", events: [{ day: 1, kind: "upstream" }, { day: 2, kind: "pause" }], expected: [0] },
  { name: "Pays before weekly check", events: [paid(5)], expected: [0, 3] },
];

// Independent comparator. Reuse only external events, never Collectant's plan.
function manual(s: Scenario, interval: number) {
  const attempts: number[] = [];
  let balance = full, waitThrough = -1, stopped = false;
  for (let day = 0; day <= 60; day++) {
    for (const e of s.events.filter(e => e.day === day)) {
      if (e.kind === "receipt") balance -= e.amount;
      else if (e.kind === "promise") waitThrough = e.until;
      else if (e.kind !== "upstream") stopped = true;
    }
    if (day % interval === 0 && balance > 0 && !stopped && day > waitThrough && attempts.length < 3) {
      attempts.push(day);
      if (s.bounce) stopped = true;
    }
  }
  return attempts;
}

export async function simulateCollections(mode: "separate" | "combined" | "intake" | "weekly-repeat" = "intake") {
  const atIntake = mode === "intake" || mode === "weekly-repeat";
  const setupRevision = atIntake ? 1 : 3;
  const decisionsPerAttempt = mode === "separate" ? 2 : 1;
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table organizations(id uuid primary key, deleted_at timestamptz);
      create table organization_members(organization_id uuid,user_id uuid,joined_at timestamptz,revoked_at timestamptz,role text);
      insert into organizations values ('${org}',null);
      insert into organization_members values ('${org}','${actor}',now(),null,'member');`);
    // Advance only the disposable database clock. Keep the order and date checks intact.
    const sql = await readFile("supabase/collectant_review_candidate.sql", "utf8");
    await db.exec(sql.replaceAll("default now()", "default current_setting('simulation.instant')::timestamptz")
      .replaceAll("clock_timestamp()", "current_setting('simulation.instant')::timestamptz"));
    await db.exec("set role service_role");
    const rpc: ReviewRpc = async input => (await db.query<{ result: unknown }>(
      "select public.collectant_review_v1($1::jsonb) result", [JSON.stringify(input)])).rows[0]!.result;
    let day = 0;
    const service = createCollectantService(postgresCollectantRepository(rpc), async () => scope, () => date(day));
    const cases = scenarios.map((s,i) => ({ ...s,
      expected: mode !== "weekly-repeat" ? s.expected : s.expected.length === 3 ? [0, 7, 14]
        : s.expected[1] === 3 ? [0] : s.expected,
      id: "trial-" + i, attempts: [] as number[] }));
    const read = async (id: string) => (await service.getCase(id))!.state;
    async function step(id: string, body: object, reply = false) {
      const state = await read(id);
      const email = state.emails?.at(-1);
      const requestId = "step-" + state.revision;
      return service.submit({ kind: "command", caseId: id, requestId,
        command: { ...body, expectedRevision: state.revision, reference: requestId,
          ...(reply && email ? { replyTo: email.revision } : {}) } });
    }
    for (const s of cases) {
      await service.submit({ kind: "enroll", caseId: s.id, requestId: "start", intake: {
        payer: "Fictional " + s.id, reference: s.id, currency: "INR", dueDate: date(-10), cashDueMinor: full, blocker: "unknown",
        ...(atIntake ? { payerEvidence: "step-1", initialContact: { status: "authorized", reference: "step-2" } } : {}),
      } });
      if (atIntake) continue;
      await step(s.id, { type: "evidence", kind: "obligor" });
      await step(s.id, { type: "contact", status: "authorized" });
    }

    async function email(state: CollectantCase, index: number, bounced: boolean) {
      const caseId = state.id, today = date(day);
      const target = { ...scope, caseId, day: today, revision: state.revision };
      const base = await readDraft(rpc, scope, state, today);
      assert.ok(base && !base.approved);
      const decision = { key: base.key, version: base.version, approved: true, body: base.body };
      const source = { organizationId: org, caseId };
      const journal = appendEvidenceJournal([], { caseId, requestId: "payer", expectedCaseRevision: setupRevision,
        expectedEvidenceRevision: 0, command: { kind: "register", evidence: { ...source, id: "payer",
          recordedAtRevision: setupRevision, sourceReference: "fixture", sourceKind: "agreement", reviewState: "operator_reviewed",
          fact: { kind: "obligor", payer: state.intake.payer } } } }, scope, date(0), setupRevision, 0);
      // An operator's intake notes alone cannot authorize the email route.
      if (atIntake && index === 0) {
        const before = await previewCombined(rpc, scope, target, base);
        assert.equal(before.token, undefined);
        assert.ok(before.issues.length);
      }
      await publishReviewSources(rpc, scope, target, index, {
        contact: { ...source, reference: "demo", version: "1", channel: "email", authorized: true, objection: false },
        payment: { ...source, version: String(state.revision), currency: "INR", remainingMinor: remainingCash(state), reconciliationClear: true },
        manualOwnershipClear: true, evidenceHead: 1, evidenceEvents: journal.events });
      if (mode === "separate") {
        await reviewDraft(rpc, scope, target, today, decision);
      } else {
        const preview = await previewCombined(rpc, scope, target, base);
        assert.ok(preview.token);
        await approveCombined(rpc, scope, target, today, decision, preview.token);
      }
      const draft = await readDraft(rpc, scope, state, today);
      assert.ok(draft?.approved);
      const { token, approved } = await checkContact(rpc, scope, target, draft);
      assert.ok(token);
      if (mode === "separate") await approveContact(rpc, scope, target, today, token);
      else assert.ok(approved);
      const messageId = caseId + "-" + index;
      const resolve = async () => ({ ...source, ...token, messageId, route: "demo", status: bounced ? "bounced" : "delivered",
        occurredAt: today + "T10:00:00Z", subject: draft.subject, body: draft.body });
      const record = () => recordEmailOutcome(rpc, scope, target, today, messageId, resolve);
      assert.equal((await record()).replayed, false);
      assert.equal((await record()).replayed, true);
    }

    let timers = 0;
    for (; day <= 60; day++) {
      await db.query("select set_config('simulation.instant',$1,false)", [date(day) + "T10:00:00Z"]);
      for (const s of cases) for (const e of s.events.filter(e => e.day === day)) {
        switch (e.kind) {
          case "receipt": await step(s.id, { type: "receipt", amountMinor: e.amount, currency: "INR" }); break;
          case "promise": await step(s.id, { type: "promise", amountMinor: full, date: date(e.until) }, true); break;
          case "refusal": await step(s.id, { type: "refusal", amountMinor: e.amount }, true); break;
          case "dispute": await step(s.id, { type: "dispute", open: true }, true); break;
          case "objection": await step(s.id, { type: "contact", status: "objected" }, true); break;
          case "claim": await step(s.id, { type: "claim", status: "reported" }, true); break;
          case "upstream": await step(s.id, { type: "upstream_claim" }, true); break;
          case "pause": await step(s.id, { type: "pause", paused: true }); break;
          case "refer": await step(s.id, { type: "refer", owner: "Demo reviewer", reviewOn: date(12) }); break;
          case "close": await step(s.id, { type: "close", reason: "unresolved" }); break;
        }
      }
      const batch = await runCollectantReviews(rpc, org, date(day));
      assert.equal(batch.failed, 0);
      timers += batch.reviewed;
      const inbox = await rpc({ op: "inbox", org, actor }) as { caseId: string; task: { kind: string }; executionAuthorized: boolean }[];
      for (const plan of inbox) {
        assert.equal(plan.executionAuthorized, false);
        if (plan.task.kind !== "proposal") continue;
        const s = cases.find(s => s.id === plan.caseId)!;
        // Defer only routine repeats. Missed commitments retain their own review date.
        const last = s.attempts.at(-1);
        const state = await read(s.id);
        const task = nextCollectantTask(state, date(day));
        if (mode === "weekly-repeat" && last !== undefined && day - last < 7 &&
            task.kind === "proposal" && task.action === "request_status") continue;
        assert.equal(s.expected[s.attempts.length], day, "Unexpected contact on " + s.name);
        await email(state, s.attempts.length, !!s.bounce);
        s.attempts.push(day);
      }
    }
    const rows = await Promise.all(cases.map(async s => {
      const state = await read(s.id);
      assert.deepEqual(s.attempts, s.expected, s.name);
      assert.equal(cashReceived(state), s.events.reduce((sum,e) => sum + (e.kind === "receipt" ? e.amount : 0), 0));
      return { scenario: s.name, attempts: s.attempts, weekly: manual(s, 7), frequent: manual(s, 3),
        received: cashReceived(state) / 100, balance: remainingCash(state) / 100, outcome: nextCollectantTask(state, date(60)).title };
    }));
    const [report] = await loadPerformance(rpc, scope, date(61));
    assert.ok(report && report.cases === rows.length);
    assert.equal(report.delivered + report.bounced, rows.reduce((n,r) => n + r.attempts.length, 0));
    const evidenceAndContact = atIntake ? 0 : cases.length * 2;
    assert.equal(report.steps, evidenceAndContact + cases.reduce((n,s) => n + s.events.length + decisionsPerAttempt * s.attempts.length, 0));
    for (const m of report.milestones) {
      assert.equal(m.cases, cases.length);
      assert.equal(m.received, cases.flatMap(s => s.events).reduce((n,e) =>
        n + (e.kind === "receipt" && e.day <= m.window ? e.amount : 0), 0));
    }
    const attempts = report.delivered + report.bounced;
    const workload = {
      attempts, weekly: rows.flatMap(r => r.weekly).length, frequent: rows.flatMap(r => r.frequent).length,
      evidenceAndContact, includingIntake: report.steps + cases.length, eventUpdates: cases.reduce((sum,s) => sum + s.events.length, 0),
      decisions: attempts * decisionsPerAttempt,
    };
    return { rows, timers, report, workload };
  } finally {
    await db.close();
  }
}

// Equal attempt counts allow a direct break-even estimate against the weekly
// baseline. Exclude work common to both arms. These costs are hypotheses.
export function breakEvenSeconds(attempts: number, extraActions: number, secondsPerAction: number) {
  if (!Number.isSafeInteger(attempts) || attempts < 1 || !Number.isSafeInteger(extraActions) ||
      extraActions < 0 || !Number.isFinite(secondsPerAction) || secondsPerAction < 0)
    throw new Error("Invalid effort assumptions");
  return extraActions * secondsPerAction / attempts;
}
