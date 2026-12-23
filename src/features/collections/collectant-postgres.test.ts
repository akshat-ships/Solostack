import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { checkScheduledThreads, mailboxService } from "./collectant-mailbox";
import { syncGmailThread } from "./collectant-gmail";
import { importCases } from "./collectant-import";
import { caseEffort, loadPerformance } from "./collectant-performance";
import { payerStrategy, recommendStrategy } from "./collectant-strategy";
import { brevoSubmission, brevoEvidence, pendingDispatch } from "./collectant-brevo";
import { verifyPriorContact, submitApprovedEmail, reconcileDispatch, type DispatchProvider } from "./collectant-dispatch";
import { recordEmailOutcome } from "./collectant-email-outcome";
import { nextCollectantTask } from "./collectant-workflow";
import { approveCombined, previewCombined, approveContact, checkContact, publishReviewSources } from "./collectant-contact-review";
import { appendEvidenceJournal } from "./collectant-evidence-journal";
import { readDraft, reviewDraft, composeDraft } from "./collectant-draft";
import { saveDashboardCase } from "./collectant-dashboard";
import { listCollectantCases, postgresCollectantRepository, runCollectantReviews, type ReviewRpc } from "./collectant-postgres";
import { createCollectantService } from "./collectant-service";
import { collectantExamples, remainingCash } from "./collectant-workflow";

const org = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const actor = "20000000-0000-4000-8000-000000000001";
const day = "2026-12-18", due = "2026-12-21";
const intake = collectantExamples(day)[0]!.intake;
const enroll = (caseId: string) => ({ kind: "enroll", requestId: "start", caseId, intake: { ...intake, reference: caseId } });
const command = (caseId: string, expectedRevision: number, body: object) => ({
  kind: "command", requestId: "op-" + expectedRevision, caseId, command: { expectedRevision, reference: "sample", ...body },
});
let db: PGlite, dir: string;
const rpc: ReviewRpc = async input => (await db.query<{ result: unknown }>(
  "select public.collectant_review_v1($1::jsonb) result", [JSON.stringify(input)],
)).rows[0]!.result;
const service = (organizationId = org, adapter = rpc) => createCollectantService(postgresCollectantRepository(adapter),
  async () => ({ organizationId, actorId: actor, role: "member" }), () => day);
async function schedule(id: string) {
  await service().submit(enroll(id));
  await service().submit(command(id, 1, { type: "refer", owner: "Demo owner", reviewOn: due }));
}

describe("Collectant PostgreSQL rehearsal", () => {
  before(async () => {
    dir = await mkdtemp(join(tmpdir(), "collectant-test-"));
    db = new PGlite(dir);
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table public.organizations(id uuid primary key, deleted_at timestamptz);
      create table public.organization_members(organization_id uuid, user_id uuid, joined_at timestamptz, revoked_at timestamptz, role text);
      insert into public.organizations values ('${org}',null),('${other}',null);
      insert into public.organization_members select id,'${actor}',now(),null,'member' from public.organizations;
    `);
    await db.exec(await readFile("supabase/collectant_review_candidate.sql", "utf8"));
    await db.exec("set role service_role");
  });
  after(async () => {
    await db.close();
    await rm(dir, { recursive: true, force: true });
  });

  it("preserves case and due plan over a database restart and processes a duplicate timer only once", async () => {
    await schedule("restart");
    await db.close();
    db = new PGlite(dir);
    await db.exec("set role service_role");
    assert.equal((await service().getCase("restart"))!.state.referral?.owner, "Demo owner");
    assert.equal((await runCollectantReviews(rpc, org, day)).reviewed, 0);
    const batch = await rpc({ op: "due", day: due, org });
    const repeat: ReviewRpc = x => x.op === "due" ? Promise.resolve(batch) : rpc(x);
    assert.deepEqual(await runCollectantReviews(repeat, org, due), { reviewed: 1, superseded: 0, failed: 0 });
    assert.deepEqual(await runCollectantReviews(repeat, org, due), { reviewed: 0, superseded: 1, failed: 0 });
    assert.deepEqual(await rpc({ op: "due", org, day: due }), []);
    const inbox = await rpc({ op: "inbox", org, actor }) as { task: { kind: string }; executionAuthorized: boolean }[];
    assert.equal(inbox[0]!.task.kind, "review");
    assert.equal(inbox[0]!.executionAuthorized, false);
    assert.equal((await service().getCase("restart"))!.state.revision, 2);
  });

  it("does not replace a new transfer claim with a stale referral review", async () => {
    await schedule("claim");
    const batch = await rpc({ op: "due", day: due, org });
    await service().submit(command("claim", 2, { type: "claim", status: "reported" }));
    const result = await runCollectantReviews(x => x.op === "due" ? Promise.resolve(batch) : rpc(x), org, due);
    assert.equal(result.superseded, 1);
    const inbox = await rpc({ op: "inbox", org, actor }) as { caseId: string; task: { action: string } }[];
    assert.equal(inbox.find(p => p.caseId === "claim")!.task.action, "verify_claim");
    assert.equal(remainingCash((await service().getCase("claim"))!.state), intake.cashDueMinor);
  });

  it("rejects duplicates and stale revisions while supporting retries and separate workspaces", async () => {
    const request = enroll("unique");
    await service().submit(request);
    assert.equal((await service().submit(request)).replayed, true);
    await assert.rejects(service().submit({ ...request, caseId: "duplicate" }));
    assert.equal(await service().getCase("duplicate"), null);
    assert.equal(await service(other).getCase("unique"), null);
    await service(other).submit(request);
    await service().submit(command("unique", 1, { type: "refusal", amountMinor: intake.cashDueMinor }));
    await assert.rejects(service().submit({ ...command("unique", 1, { type: "pause", paused: true }), requestId: "stale" }));
    assert.equal((await service(other).getCase("unique"))!.state.revision, 1);
  });

  it("recovers an ambiguous committed write and a competing append without duplicating history", async () => {
    const request = enroll("response-lost");
    const lost: ReviewRpc = async x => {
      const response = await rpc(x);
      if (x.op === "append") throw new Error("Lost response");
      return response;
    };
    await assert.rejects(service(org, lost).submit(request), /Lost response/);
    assert.equal((await service().submit(request)).replayed, true);
    const pause = command(request.caseId, 1, { type: "pause", paused: true });
    let competing = true;
    const race: ReviewRpc = async x => {
      if (x.op === "append" && competing) {
        competing = false;
        await service().submit(pause);
      }
      return rpc(x);
    };
    assert.equal((await service(org, race).submit(pause)).replayed, true);
    const state = (await service().getCase(request.caseId))!.state;
    assert.equal(state.revision, 2);
    assert.equal(state.policy.paused, true);
  });

  it("scans beyond one page and retries a failed case without repeating completed work", async () => {
    for (let i = 0; i < 21; i++) await schedule("batch-" + i);
    const damaged: ReviewRpc = async x => {
      const result = await rpc(x);
      if (x.op === "due" && Array.isArray(result)) {
        for (const row of result) if (row.id === "batch-0") row.events.pop();
      }
      return result;
    };
    assert.deepEqual(await runCollectantReviews(damaged, org, due), { reviewed: 20, superseded: 0, failed: 1 });
    assert.deepEqual(await runCollectantReviews(rpc, org, due), { reviewed: 1, superseded: 0, failed: 0 });
    assert.deepEqual(await runCollectantReviews(rpc, org, due), { reviewed: 0, superseded: 0, failed: 0 });
  });

  it("turns a missed promise into one unapproved proposal with an immutable prior plan", async () => {
    const id = "promise";
    const client = service();
    await client.submit(enroll(id));
    await client.submit(command(id, 1, { type: "evidence", kind: "obligor" }));
    await client.submit(command(id, 2, { type: "contact", status: "authorized" }));
    await client.submit(command(id, 3, { type: "promise", date: due, amountMinor: intake.cashDueMinor }));
    assert.equal((await runCollectantReviews(rpc, org, due)).reviewed, 0);
    assert.equal((await runCollectantReviews(rpc, org, "2026-12-22")).reviewed, 1);
    const inbox = await rpc({ op: "inbox", org, actor }) as { caseId: string; task: { action: string }; approved: boolean }[];
    const plan = inbox.find(p => p.caseId === id)!;
    assert.equal(plan.task.action, "follow_up_commitment");
    assert.equal(plan.approved, false);
    await assert.rejects(client.submit(command(id, 4, { type: "approve" })), /supervised/);
    assert.equal((await client.getCase(id))!.state.policy.attempts, 0);
    await db.exec("reset role");
    const history = await db.query("select reason,payload->'task'->>'kind' as kind from collectant_private.plans where id=$1 and revision=4 order by version", [id]);
    assert.deepEqual(history.rows, [{ reason: "event", kind: "wait" }, { reason: "timer", kind: "proposal" }]);
    await db.exec("set role service_role");
  });

  it("saves an initial refusal atomically and keeps the dashboard scoped to its original actor and workspace", async () => {
    const identity = { organizationId: org, actorId: actor, role: "member" };
    const caseId = "dashboard";
    const target = { ...identity, caseId, day, revision: 0 };
    const request = { ...enroll(caseId), requestId: crypto.randomUUID(), intake: {
      ...intake, reference: "DASH-1", initialRefusal: { amountMinor: intake.cashDueMinor, reference: "Sample refusal" },
    } };
    const submit = (data: unknown) => saveDashboardCase(identity, target, day, data, service());
    await assert.rejects(submit({ ...request, intake: { ...request.intake, initialRefusal: { amountMinor: intake.cashDueMinor + 1, reference: "bad" } } }));
    assert.equal(await service().getCase(caseId), null);
    for (const changed of [{ organizationId: other }, { actorId: other }, { role: "viewer" }]) {
      await assert.rejects(saveDashboardCase({ ...identity, ...changed }, target, day, request, service()));
    }
    await assert.rejects(saveDashboardCase(identity, target, due, request, service()));
    await assert.rejects(submit({ ...request, caseId: "another" }));
    await assert.rejects(submit({ ...request, organizationId: other }));
    assert.deepEqual(await submit(request), { caseId, revision: 1 });
    assert.deepEqual(await submit(request), { caseId, revision: 1 });
    const stored = (await service().getCase(caseId))!;
    assert.equal(stored.state.refusal?.amountMinor, intake.cashDueMinor);
    assert.equal(stored.events[0]!.policyVersion, 2);
    const rows = await listCollectantCases(rpc, identity, null);
    assert.equal(rows.rows.find(row => row.id === caseId)?.title, "Review the payment refusal");
    assert.equal(rows.rows.length, 25);
    assert.ok(rows.next);
    const later = await listCollectantCases(rpc, identity, rows.next);
    assert.ok(later.rows.length);
    assert.ok(later.rows.every(r => !rows.rows.some(first => first.id === r.id)));
    const otherRows = await listCollectantCases(rpc, { ...identity, organizationId: other }, null);
    assert.ok(!otherRows.rows.some(row => row.id === caseId));
    const edit = (body: object) => saveDashboardCase(identity, { ...target, revision: 1 }, day,
      { ...command(caseId, 1, body), requestId: crypto.randomUUID() }, service());
    await assert.rejects(edit({ type: "approve" }), /supervised/);
    await edit({ type: "claim", status: "reported" });
    await assert.rejects(edit({ type: "close", reason: "withdrawn" }));
    assert.equal((await service().getCase(caseId))!.state.pendingClaim, "sample");
  });

  const identity = { organizationId: org, actorId: actor, role: "member" };
  async function prepareCopy(id: string) {
    await service().submit(enroll(id));
    await service().submit(command(id, 1, { type: "evidence", kind: "obligor" }));
    assert.equal(composeDraft((await service().getCase(id))!.state, day, org), null);
    await service().submit(command(id, 2, { type: "contact", status: "authorized" }));
    const state = (await service().getCase(id))!.state;
    const draft = (await readDraft(rpc, identity, state, day))!;
    assert.match(draft.body, /Which document/);
    assert.match(draft.body, /48,500/);
    const target = { ...identity, caseId: id, day, revision: 3 };
    const decision = { key: draft.key, version: 0, approved: true, body: draft.body + " Please confirm." };
    return { state, target, decision };
  }

  it("binds wording to the session, day and exact text without authorizing contact", async () => {
    const { state, target, decision } = await prepareCopy("copy");
    const save = (data: unknown) => reviewDraft(rpc, identity, target, day, data);
    await assert.rejects(reviewDraft(rpc, { ...identity, organizationId: other }, target, day, decision));
    await assert.rejects(reviewDraft(rpc, identity, target, due, decision));
    for (const patch of [{ body: " " }, { key: "a".repeat(64) }, { recipient: "fake" }, { body: "a\u202eb" }]) {
      await assert.rejects(save({ ...decision, ...patch }));
    }
    await save({ ...decision, approved: false });
    await assert.rejects(save(decision));
    const approve = { ...decision, version: 1 };
    await save(approve);
    await save(approve);
    await assert.rejects(save({ ...approve, body: "Conflicting change" }));
    const latest = (await readDraft(rpc, identity, state, day))!;
    assert.equal(latest.version, 2);
    assert.equal(latest.approved, true);
    assert.equal(latest.body, decision.body);
    assert.equal((await readDraft(rpc, identity, state, due))!.approved, false);
    await assert.rejects(save({ ...decision, version: 2, approved: false, body: "Changed during withdrawal" }));
    await assert.rejects(save({ ...decision, version: 2, body: "Changed after approval" }));
    await save({ ...decision, version: 2, approved: false });
    assert.equal((await readDraft(rpc, identity, state, day))!.approved, false);
    assert.deepEqual((await service().getCase("copy"))!.state, state);
  });

  it("blocks a concurrent refusal at commit and drops approved wording after a payment claim", async () => {
    const { target, decision } = await prepareCopy("refused-copy");
    const race: ReviewRpc = async input => {
      if (input.op === "review_copy") await service().submit(command(target.caseId, 3, { type: "refusal", amountMinor: intake.cashDueMinor }));
      return rpc(input);
    };
    await assert.rejects(reviewDraft(race, identity, target, day, decision), /Case changed/);
    assert.equal(await readDraft(rpc, identity, (await service().getCase(target.caseId))!.state, day), null);
    const claim = await prepareCopy("claimed-copy");
    await reviewDraft(rpc, identity, claim.target, day, claim.decision);
    await service().submit(command(claim.target.caseId, 3, { type: "claim", status: "reported" }));
    assert.equal(await readDraft(rpc, identity, (await service().getCase(claim.target.caseId))!.state, day), null);
    await assert.rejects(reviewDraft(rpc, identity, claim.target, day, claim.decision));
  });

  it("tailors the question to the blocker and waits through the promised day", async () => {
    const { state } = await prepareCopy("tailored-copy");
    for (const [blocker, pattern] of [["unknown", /next payment date/], ["approval_pending", /remaining approval/],
      ["cash_shortfall", /initial payment/], ["agency_dependency", /your agency/]] as const) {
      assert.match(composeDraft({ ...state, policy: { ...state.policy, blocker } }, day, org)!.body, pattern);
    }
    await service().submit(command(state.id, 3, { type: "promise", amountMinor: 100000, date: due }));
    const promised = (await service().getCase(state.id))!.state;
    assert.equal(composeDraft(promised, due, org), null);
    assert.match(composeDraft(promised, "2026-12-22", org)!.body, /1,000.00 on 2026-12-21/);
  });

  async function contactFixture(caseId: string, day = "2026-12-18", approve = true) {
    const client = createCollectantService(postgresCollectantRepository(rpc), async () => identity, () => day);
    await client.submit({ ...enroll(caseId), intake: { ...intake, reference: caseId, dueDate: day, blocker: "unknown" } });
    await client.submit(command(caseId, 1, { type: "evidence", kind: "obligor" }));
    await client.submit(command(caseId, 2, { type: "contact", status: "authorized" }));
    const state = (await client.getCase(caseId))!.state;
    const target = { ...identity, caseId, day, revision: 3 };
    const base = (await readDraft(rpc, identity, state, day))!;
    const decision = { key: base.key, version: 0, approved: true, body: base.body };
    if (approve) await reviewDraft(rpc, identity, target, day, decision);
    const draft = (await readDraft(rpc, identity, state, day))!;
    const source = { organizationId: org, caseId };
    const evidence = appendEvidenceJournal([], { caseId, requestId: "payer", expectedCaseRevision: 3,
      expectedEvidenceRevision: 0, command: { kind: "register", evidence: { ...source, id: "agreement", recordedAtRevision: 3,
        sourceReference: "sample agreement", sourceKind: "agreement", reviewState: "operator_reviewed",
        fact: { kind: "obligor", payer: intake.payer } } } }, identity, day, 3, 0);
    const sources = {
      contact: { ...source, reference: "finance", version: "v1", channel: "email", authorized: true, objection: false },
      payment: { ...source, version: "p1", currency: intake.currency, remainingMinor: intake.cashDueMinor, reconciliationClear: true },
      manualOwnershipClear: true, evidenceHead: 1, evidenceEvents: evidence.events,
    };
    const check = () => checkContact(rpc, identity, target, draft);
    const publish = (n: number, patch = {}) => publishReviewSources(rpc, identity, target, n, { ...sources, ...patch });
    return { caseId, state, target, decision, sources, check, publish, client, draft };
  }

  it("records both approvals atomically and rejects stale or changed submissions", async () => {
    const { target, draft, state, sources, publish, decision } = await contactFixture("combined", day, false);
    const preview = () => previewCombined(rpc, identity, target, draft);
    const current = async () => (await readDraft(rpc, identity, state, day))!;
    assert.equal((await preview()).token, undefined);
    await assert.rejects(checkContact(rpc, identity, target, draft));
    await publish(0);
    const stale = (await preview()).token!;
    const race: ReviewRpc = async input => {
      if (input.op === "approve_combined") await publish(1, { contact: { ...sources.contact, objection: true } });
      return rpc(input);
    };
    await assert.rejects(approveCombined(race, identity, target, day, decision, stale), /Review changed/);
    assert.equal((await current()).version, 0);
    assert.equal((await preview()).token, undefined);
    await publish(2);
    await assert.rejects(approveCombined(rpc, identity, target, day, decision, stale));
    const token = (await preview()).token!;
    const save = (body: string) => approveCombined(rpc, identity, target, day, { ...decision, body }, token);
    await assert.rejects(save("  "));
    await assert.rejects(approveCombined(rpc, identity, target, due, decision, token));
    const broken: ReviewRpc = input => rpc(input.op === "approve_combined" ? { ...input, proposalKey: null } : input);
    await assert.rejects(approveCombined(broken, identity, target, day, decision, token));
    assert.equal((await current()).version, 0);
    await save("Edited email");
    await save("Edited email");
    await assert.rejects(save("Changed retry"));
    const approved = await current();
    assert.equal(approved.version, 1);
    assert.equal(approved.body, "Edited email");
    assert.ok((await checkContact(rpc, identity, target, approved)).approved);
    await reviewDraft(rpc, identity, target, day, { ...decision, version: 1, body: approved.body, approved: false });
    await assert.rejects(save("Edited email"));
    assert.equal((await current()).approved, false);
  });

  it("requires scoped sources and binds contact approval to current wording and review day", async () => {
    const { caseId, state, target, decision, sources, check, publish } = await contactFixture("contact");
    assert.equal((await check()).token, undefined);
    await assert.rejects(publish(0, { payment: { ...sources.payment, caseId: "wrong" } }));
    await assert.rejects(publish(0, { contact: { ...sources.contact, organizationId: other } }));
    await publish(0);
    const token = (await check()).token!;
    assert.ok(token);
    await assert.rejects(approveContact(rpc, identity, target, due, token));
    await assert.rejects(approveContact(rpc, identity, target, day, { ...token, authorized: true }));
    await assert.rejects(approveContact(rpc, { ...identity, actorId: other }, target, day, token));
    await approveContact(rpc, identity, target, day, token);
    await approveContact(rpc, identity, target, day, token);
    assert.equal((await check()).approved, true);
    assert.deepEqual((await service().getCase(caseId))!.state, state);
    await reviewDraft(rpc, identity, target, day, { ...decision, version: 1, approved: false });
    await assert.rejects(approveContact(rpc, identity, target, day, token));
    await reviewDraft(rpc, identity, target, day, { ...decision, version: 2 });
    const fresh = (await readDraft(rpc, identity, state, day))!;
    assert.equal((await checkContact(rpc, identity, target, fresh)).approved, false);
  });

  it("blocks changed permissions at commit and invalidates approval on unreconciled payments", async () => {
    const { target, sources, check, publish } = await contactFixture("contact-race");
    await publish(0);
    const token = (await check()).token!;
    const race: ReviewRpc = async input => {
      if (input.op === "contact_review") await publish(1, { contact: { ...sources.contact, objection: true } });
      return rpc(input);
    };
    await assert.rejects(approveContact(race, identity, target, day, token), /Review changed/);
    assert.match((await check()).issues.join(), /objected/);
    await publish(2);
    await assert.rejects(approveContact(rpc, identity, target, day, token));
    await approveContact(rpc, identity, target, day, (await check()).token!);
    await publish(3, { payment: { ...sources.payment, remainingMinor: 0 } });
    assert.equal((await check()).approved, false);
    assert.match((await check()).issues.join(), /Reconcile/);
    await publish(4, { payment: { ...sources.payment, reconciliationClear: false }, manualOwnershipClear: false });
    assert.equal((await check()).issues.length, 2);
  });

  it("keeps evidence restrictions when a source refresh tries to drop a reported payment", async () => {
    const { caseId, sources, check, publish, target } = await contactFixture("contact-evidence");
    await publish(0);
    const token = (await check()).token!;
    const report = appendEvidenceJournal(sources.evidenceEvents, { caseId, requestId: "report", expectedCaseRevision: 3,
      expectedEvidenceRevision: 1, command: { kind: "register", evidence: { organizationId: org, caseId, id: "reply",
        recordedAtRevision: 3, sourceReference: "sample reply", sourceKind: "payer_reply", reviewState: "candidate",
        fact: { kind: "reported_payment", amountText: null, dateText: null } } } }, identity, day, 3, 1);
    await publish(1, { evidenceHead: 2, evidenceEvents: report.events });
    await assert.rejects(publish(2), /Evidence history changed/);
    assert.match((await check()).issues.join(), /reports payment/);
    await assert.rejects(approveContact(rpc, identity, target, day, token));
  });

  async function deliveryFixture(caseId: string) {
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const fixture = await contactFixture(caseId, day);
    const { target, check, publish, draft } = fixture;
    await publish(0);
    const token = (await check()).token!;
    await approveContact(rpc, identity, target, day, token);
    const messageId = "mail-" + caseId;
    const source = { ...token, organizationId: org, caseId, messageId, status: "delivered",
      occurredAt: new Date().toISOString(), subject: draft.subject, body: draft.body, route: "finance" };
    const record = (patch = {}, adapter = rpc) => recordEmailOutcome(adapter, identity, target, day, messageId,
      async () => ({ ...source, ...patch }));
    return { ...fixture, day, source, record };
  }

  it("requires a fresh clear thread for the original sender before a follow-up", async () => {
    const { record, source } = await deliveryFixture("preflight-mail");
    const { events, receipt } = await record();
    const version = crypto.randomUUID();
    const clear = async (sent: string) => {
      assert.equal(sent, source.messageId);
      return { version, pending: 0 };
    };
    await assert.rejects(verifyPriorContact(events, actor));
    await assert.rejects(verifyPriorContact(events, actor, async () => ({ version, pending: 1 })));
    await assert.rejects(verifyPriorContact(events, crypto.randomUUID(), clear));
    await assert.rejects(verifyPriorContact([...events, receipt], actor, clear));
    assert.deepEqual(await verifyPriorContact(events, actor, clear), { checkedVersion: version, checkedSent: source.messageId });
  });

  it("checks Brevo delivery by dispatch tag and rejects mismatched or ambiguous events", async () => {
    const { target, source, caseId } = await deliveryFixture("brevo-case");
    const route = { organizationId: org, caseId, route: "finance", contactVersion: "v1",
      key: "test-key", sender: "test@example.com", recipient: "recipient@example.com" };
    const messageId = "<test@example.com>";
    let tag = "";
    const provider = brevoSubmission(route, async (url, init) => {
      assert.equal(String(url), "https://api.brevo.com/v3/smtp/email");
      const payload = JSON.parse(String(init?.body));
      assert.equal(payload.textContent, source.body);
      assert.equal(payload.to[0].email, route.recipient);
      tag = payload.tags[0];
      assert.equal(payload.headers.IdempotencyKey, tag);
      return Response.json({ messageId }, { status: 201 });
    });
    assert.equal(await submitApprovedEmail(rpc, identity, target, source, provider), "accepted");
    const pending = (await pendingDispatch(rpc, target))!;
    assert.equal(pending.details!.dispatchId, tag);
    const event = { messageId, tag, event: "delivered", email: route.recipient, from: route.sender, date: new Date().toISOString() };
    const evidence = (...events: unknown[]) => brevoEvidence(route, pending, async (url, init) => {
      assert.equal(new URL(String(url)).searchParams.get("tags"), JSON.stringify([tag]));
      assert.equal(init?.redirect, "error");
      return Response.json({ events });
    });
    await assert.rejects(evidence({ ...event, tag: "other" }));
    await assert.rejects(evidence({ ...event, email: "wrong@example.com" }));
    await assert.rejects(reconcileDispatch(rpc, identity, target, await evidence(event, { ...event, event: "hardBounce" })));
    await assert.rejects(reconcileDispatch(rpc, identity, target, await evidence({ ...event, event: "deferred" })));
    assert.ok((await reconcileDispatch(rpc, identity, target, await evidence(event))).appended);
    assert.equal(await pendingDispatch(rpc, target), null);
  });

  it("recovers a lost submission acknowledgement without sending twice or assuming delivery", async () => {
    const { source, target, client, caseId, record } = await deliveryFixture("lost-ack");
    let sends = 0, dispatchId = "";
    const provider: DispatchProvider = {
      async submit(message) {
        sends++;
        dispatchId = message.dispatchId;
        throw new Error("timeout");
      },
      lookup: async () => ({ dispatchId, messageId: source.messageId }),
      receipt: async () => ({ ...source, occurredAt: new Date().toISOString() }),
    };
    const send = () => submitApprovedEmail(rpc, identity, target, source, provider);
    assert.equal(await send(), "unconfirmed");
    await assert.rejects(send(), /already claimed/);
    await assert.rejects(record(), /receipt mismatch/);
    assert.equal((await client.getCase(caseId))!.state.revision, 3);
    await assert.rejects(reconcileDispatch(rpc, identity, target, { ...provider, lookup: async () =>
      ({ dispatchId: crypto.randomUUID(), messageId: source.messageId }) }), /Unconfirmed/);
    assert.ok((await reconcileDispatch(rpc, identity, target, provider)).appended);
    assert.equal(sends, 1);
  });

  it("pins approved copy and rejects withdrawal before reserving a dispatch", async () => {
    const { source, target, day, decision, client, caseId } = await deliveryFixture("send-once");
    const messages: Parameters<DispatchProvider["submit"]>[0][] = [];
    const provider: DispatchProvider = {
      submit: async message => {
        messages.push(message);
        return { dispatchId: message.dispatchId, messageId: source.messageId };
      },
      lookup: async () => assert.fail(),
      receipt: async () => ({ ...source, occurredAt: new Date().toISOString(), status: "bounced" }),
    };
    const race: ReviewRpc = async input => {
      if (input.op === "dispatch_claim") await reviewDraft(rpc, identity, target, day, { ...decision, version: 1, approved: false });
      return rpc(input);
    };
    await assert.rejects(submitApprovedEmail(race, identity, target, source, provider), /Wording changed/);
    assert.equal(messages.length, 0);
    const next = await deliveryFixture("accepted-only");
    const accepted = await submitApprovedEmail(rpc, identity, next.target, next.source, {
      ...provider, submit: async m => { messages.push(m); return { dispatchId: m.dispatchId, messageId: next.source.messageId }; },
    });
    assert.equal(accepted, "accepted");
    assert.equal(messages[0]?.body, next.source.body);
    assert.equal(messages[0]?.route, next.source.route);
    assert.equal((await client.getCase(next.caseId))!.state.revision, 3);
    await assert.rejects(next.record({ status: "accepted" }));
    assert.ok((await reconcileDispatch(rpc, identity, next.target, { ...provider, receipt: async () =>
      ({ ...next.source, occurredAt: new Date().toISOString(), status: "bounced" }) })).appended);
    assert.equal((await client.getCase(caseId))!.state.revision, 3);
  });

  it("tracks one verified delivery, rejects forged reports and rechecks silence after three days", async () => {
    const { record, day, client, caseId } = await deliveryFixture("silent-mail");
    for (const patch of [{ route: "other" }, { body: "changed" }, { caseId: "other" },
      { occurredAt: "2000-01-01T00:00:00Z" }, { occurredAt: "2099-01-01T00:00:00Z" }]) await assert.rejects(record(patch));
    const result = await record();
    assert.equal(result.state.policy.attempts, 1);
    assert.equal(result.state.emails?.[0]?.status, "delivered");
    assert.equal((await record()).replayed, true);
    await assert.rejects(record({ status: "bounced" }));
    if (result.receipt.kind !== "command") assert.fail("missing receipt");
    await assert.rejects(client.submit({ ...command(caseId, 3, result.receipt.command), requestId: "forged" }), /supervised/);
    const due = new Date(Date.parse(day) + 3 * 86400000).toISOString().slice(0, 10);
    assert.equal(nextCollectantTask(result.state, day).reviewOn, due);
    await runCollectantReviews(rpc, org, due);
    const plans = await rpc({ op: "inbox", org, actor }) as { caseId: string; task: { kind: string } }[];
    assert.equal(plans.find(p => p.caseId === caseId)?.task.kind, "proposal");
    assert.equal((await client.getCase(caseId))!.state.policy.attempts, 1);
  });

  it("links a refusal to delivery, supersedes the wait and preserves the full balance", async () => {
    const { record, day, client, caseId } = await deliveryFixture("refused-mail");
    await record();
    await client.submit(command(caseId, 4, { type: "evidence", kind: "delivery" }));
    await assert.rejects(client.submit(command(caseId, 5, { type: "refusal", amountMinor: 1, replyTo: 5 })));
    const { state } = await client.submit(command(caseId, 5, { type: "refusal", amountMinor: intake.cashDueMinor, replyTo: 4 }));
    assert.deepEqual(state.emails?.[0]?.replies, [6]);
    assert.equal(nextCollectantTask(state, day).title, "Review the payment refusal");
    assert.equal(remainingCash(state), intake.cashDueMinor);
    assert.equal((await record()).state.revision, 6);
    const waits = await rpc({ op: "due", org, day: "2099-01-01" }) as { id: string }[];
    assert.ok(!waits.some(w => w.id === caseId));
  });

  it("reopens contact verification on a bounce and blocks replies to that message", async () => {
    const { record, day, client, caseId } = await deliveryFixture("bounce-mail");
    const { state } = await record({ status: "bounced" });
    assert.equal(state.policy.attempts, 0);
    assert.equal(nextCollectantTask(state, day).action, "verify_contact");
    await assert.rejects(client.submit(command(caseId, 4, { type: "claim", status: "reported", replyTo: 4 })));
  });

  it("rejects a receipt if approval is withdrawn while recording it", async () => {
    const { record, day, client, caseId, target, decision } = await deliveryFixture("revoked-mail");
    const race: ReviewRpc = async input => {
      if (input.op === "append") await reviewDraft(rpc, identity, target, day, { ...decision, version: 1, approved: false });
      return rpc(input);
    };
    await assert.rejects(record({}, race), /requires current approval/);
    assert.equal((await client.getCase(caseId))!.state.revision, 3);
  });

  it("groups only explicitly linked invoices and keeps the suggested question separate from approval", async () => {
    const client = service();
    const link = (id: string, payerRoot = "payer-1", payer = intake.payer) => ({
      ...enroll(id), requestId: crypto.randomUUID(), intake: { ...enroll(id).intake, payer, payerRoot, blocker: "unknown" },
    });
    await client.submit(enroll("payer-1"));
    await client.submit(enroll("same-name"));
    await assert.rejects(service(other).submit(link("wrong-org")), /Invalid payer link/);
    await assert.rejects(client.submit(link("wrong-name", "payer-1", "Another payer")), /Invalid payer link/);
    const target = { ...identity, day, caseId: "payer-2", revision: 0 };
    await assert.rejects(saveDashboardCase(identity, target, day, link("payer-2"), client), /link changed/);
    await saveDashboardCase(identity, { ...target, payerRoot: "payer-1" }, day, link("payer-2"), client);
    await assert.rejects(client.submit(link("nested", "payer-2")), /Invalid payer link/);
    for (const id of ["payer-1", "payer-2", "same-name"]) {
      await client.submit(command(id, 1, { type: "receipt", amountMinor: intake.cashDueMinor, currency: intake.currency }));
    }
    await client.submit(link("payer-3"));
    await client.submit(command("payer-3", 1, { type: "evidence", kind: "obligor" }));
    const { state } = await client.submit(command("payer-3", 2, { type: "contact", status: "authorized" }));
    await client.submit(link("later-case"));
    const advice = (await payerStrategy(rpc, identity, state, day))!;
    assert.equal(advice.facts.prior, 2);
    assert.equal(advice.facts.late, 2);
    assert.match(advice.question!, /cutoff/);
    const original = (await readDraft(rpc, identity, state, day))!;
    assert.doesNotMatch(original.body, /cutoff/);
    const variant = composeDraft(state, day, org, advice.question!)!;
    assert.match(variant.body, /cutoff/);
    assert.doesNotMatch(variant.body, /payer-1|payer-2/);
    assert.equal(original.approved, false);
    assert.equal(await payerStrategy(rpc, identity, (await client.getCase("same-name"))!.state, day), null);
    await assert.rejects(payerStrategy(rpc, { ...identity, organizationId: other }, state, day));
    const refused = await client.submit(command("payer-3", 3, { type: "refusal", amountMinor: intake.cashDueMinor }));
    assert.equal((await payerStrategy(rpc, identity, refused.state, day))!.question, null);
    await assert.rejects(payerStrategy(rpc, identity, state, day), /Case changed/);
  });

  it("distinguishes elapsed dates from pending claims, and ignores bounces when measuring responses", async () => {
    const { state } = await contactFixture("strategy-decisions");
    const email = { revision: 4, on: "2026-12-10", status: "delivered" as const, route: "demo", replies: [] };
    const unanswered = { ...state, emails: [email, { ...email, revision: 5 }, { ...email, status: "bounced" as const }] };
    assert.equal(recommendStrategy(unanswered, [], day)!.facts.delivered, 2);
    assert.match(recommendStrategy(unanswered, [], day)!.title, /contact first/);
    const answered = { ...state, emails: [{ ...email, replies: [5] }, { ...email, revision: 6, replies: [7] }] };
    assert.match(recommendStrategy(answered, [], day)!.title, /conversation/);
    const elapsed = { ...state, elapsedPromiseDates: ["2026-12-12", "2026-12-12"],
      policy: { ...state.policy, promise: { amount: 100, date: "2026-12-14", cashReceivedAtConfirmation: 0 } } };
    assert.equal(recommendStrategy(state, [elapsed], day)!.facts.dates, 2);
    assert.match(recommendStrategy(state, [elapsed], day)!.question!, /amount scheduled/);
    assert.equal(recommendStrategy(state, [{ ...elapsed, pendingClaim: "reported" }], day)!.facts.dates, 1);
    assert.equal(recommendStrategy({ ...state, pendingClaim: "reported" }, [elapsed], day)!.question, null);
    assert.equal(recommendStrategy(state, [{ ...elapsed, contact: "objected" }], day)!.question, null);
  });

  it("stores the chosen owner question for an elapsed commitment with the current amount and date", async () => {
    const caseId = "owner-question";
    let on = "2026-12-01";
    const client = createCollectantService(postgresCollectantRepository(rpc), async () => identity, () => on);
    await client.submit({ ...enroll(caseId), intake: { ...enroll(caseId).intake, dueDate: on,
      payerEvidence: "Agreement", initialContact: { status: "authorized", reference: "Reviewed" } } });
    await client.submit(command(caseId, 1, { type: "promise", date: "2026-12-04", amountMinor: 8000 }));
    on = "2026-12-05";
    await client.submit(command(caseId, 2, { type: "promise", date: "2026-12-10", amountMinor: 9000 }));
    on = day;
    const state = (await client.getCase(caseId))!.state;
    const advice = (await payerStrategy(rpc, identity, state, day))!;
    const draft = (await readDraft(rpc, identity, state, day))!;
    const alternative = composeDraft(state, day, org, advice.question!)!;
    const target = { ...identity, caseId, day, revision: state.revision };
    await reviewDraft(rpc, identity, target, day, { key: draft.key, version: draft.version, body: alternative.body, approved: true });
    const saved = (await readDraft(rpc, identity, state, day))!;
    assert.equal(saved.body, alternative.body);
    assert.match(saved.body, /90.00 on 2026-12-10/);
    assert.match(saved.body, /amount scheduled/);
    assert.equal(saved.approved, true);
    assert.equal((await checkContact(rpc, identity, target, saved)).token, undefined);
    assert.equal((await client.getCase(caseId))!.state.policy.attempts, 0);
  });

  it("measures all workspace cases without exposing message text or counting a claim as cash", async () => {
    const { caseId, record, client } = await deliveryFixture("analytics-mail");
    await record();
    const through = "2099-01-01";
    const before = (await loadPerformance(rpc, identity, through))[0]!;
    assert.ok(before.cases > 25);
    await client.submit(command(caseId, 4, { type: "claim", status: "reported", replyTo: 4 }));
    const claim = (await loadPerformance(rpc, identity, through))[0]!;
    assert.equal(claim.answered, before.answered + 1);
    assert.equal(claim.received, before.received);
    await client.submit(command(caseId, 5, { type: "receipt", amountMinor: 500, currency: "INR" }));
    const after = (await loadPerformance(rpc, identity, through))[0]!;
    assert.equal(after.steps, before.steps + 2);
    assert.equal(after.received, before.received + 500);
    const standard = (s: typeof after) => s.strategies.find(x => x.key === "standard")!;
    assert.equal(standard(after).paid, standard(before).paid + 1);
    assert.equal(standard(after).replied, standard(before).replied + 1);
    assert.doesNotMatch(JSON.stringify(await rpc({ op: "performance", org, actor })), /analytics-mail|Sample design client|finance|payerRoot/);
    const separate = await loadPerformance(rpc, { ...identity, organizationId: other }, through);
    assert.ok(separate.every(r => !r.delivered));
    await assert.rejects(loadPerformance(rpc, { ...identity, actorId: other }, through), /Workspace unavailable/);
  });

  it("collects effort after day 14, checks scope, and replaces totals without changing case state", async () => {
    const { caseId, record, client, day: deliveryDay } = await deliveryFixture("effort-mail");
    await record();
    const date = (n: number) => new Date(Date.parse(deliveryDay) + n * 86400000).toISOString().slice(0, 10);
    const target = { ...identity, caseId, revision: 4, day: date(15) };
    const input = { version: 0, freelancer: 0, operator: 25, manual: null };
    const save = (data: unknown) => caseEffort(rpc, identity, target, target.day, data);
    await assert.rejects(caseEffort(rpc, identity, { ...target, day: date(14) }, date(14), input), /Incomplete/);
    await assert.rejects(caseEffort(rpc, identity, target, date(16), input));
    await assert.rejects(caseEffort(rpc, { ...identity, organizationId: other }, target, target.day, input));
    await assert.rejects(caseEffort(rpc, identity, { ...target, revision: 3 }, target.day, input));
    await assert.rejects(save({ ...input, operator: -1 }));
    await assert.rejects(save({ ...input, actor: other }));
    assert.deepEqual(await save(input), { ...input, version: 1, start: deliveryDay, end: date(14) });
    assert.equal((await save(input)).version, 1);
    await assert.rejects(save({ ...input, freelancer: 10 }), /changed/);
    assert.equal((await save({ ...input, version: 1, operator: 14, manual: 0 })).version, 2);
    const report = (await loadPerformance(rpc, identity, "2099-01-01"))[0]!;
    const group = report.strategies.find(s => s.key === "standard")!;
    assert.deepEqual(group.operator, { median: 14, reported: 1 });
    assert.deepEqual(group.freelancer, { median: 0, reported: 1 });
    assert.deepEqual(group.manual, { median: 0, reported: 1 });
    assert.equal((await client.getCase(caseId))!.state.revision, 4);
  });

  it("saves a conversation once, invalidates prior contact approval and rejects stale history", async () => {
    const { caseId, target, check, publish, client } = await contactFixture("thread-review");
    await publish(0);
    const token = (await check()).token!;
    await approveContact(rpc, identity, target, day, token);
    const request = { ...command(caseId, 3, { type: "history", entries: [
      { kind: "reminder", on: "2026-12-11", quote: "Me: Reminder" },
      { kind: "refusal", on: "2026-12-12", quote: "Client: We refuse to pay", amountMinor: intake.cashDueMinor },
      { kind: "objection", on: "2026-12-13", quote: "Client: Stop contacting us" },
    ] }), requestId: crypto.randomUUID() };
    const submit = () => saveDashboardCase(identity, target, day, request, client);
    assert.deepEqual(await submit(), { caseId, revision: 4 });
    assert.deepEqual(await submit(), { caseId, revision: 4 });
    await assert.rejects(approveContact(rpc, identity, target, day, token));
    await assert.rejects(saveDashboardCase(identity, target, day, { ...request, requestId: crypto.randomUUID() }, client));
    const stored = (await client.getCase(caseId))!;
    assert.equal(stored.events.length, 4);
    assert.equal(stored.state.audit.at(-1)!.entries!.length, 3);
    assert.equal(stored.state.policy.attempts, 1);
    assert.equal(stored.state.contact, "objected");
    assert.equal(await readDraft(rpc, identity, stored.state, day), null);
    assert.equal(remainingCash(stored.state), intake.cashDueMinor);
  });

  it("previews mapped CSV columns, scopes duplicates and saves only reviewed enrollments", async () => {
    const target = { ...identity, day, secret: crypto.randomUUID() };
    const file = [
      "Customer Name,Invoice Number,Balance Due,Currency,Due Date,contactStatus,contactSource,refused,statement,payerEvidence",
      '"Demo, ""Studio""",INV-5,500.75,inr,2026-12-01,objected,Email,500.75,Declined,Contract',
      "Demo B,INV-6,99,USD,2026-12-01,,,,,",
      "Demo C,INV-7,99,USD,2026-02-30,,,,,",
      "Demo D,INV-8,99,USD,2026-12-01,authorized,,,,",
      "Demo E,INV-9,99,USD,2026-12-01,,,,,",
      "demo  e,inv-9,99,USD,2026-12-01,,,,,",
      "Demo F,INV-10,99,USD,2026-12-01,,,100,Declined,",
      "Demo G,INV-11,99,USD,2026-12-01,authorized,Permission,40,Partial,Agreement",
    ].join("\r\n");
    const run = (csv = file, selection?: unknown) => importCases(rpc, identity, target, day, csv, selection);
    const preview = await run();
    assert.ok("rows" in preview);
    const { rows, token } = preview;
    assert.equal(rows[0]!.payer, 'Demo, "Studio"');
    assert.equal(rows[0]!.intake!.cashDueMinor, 50075);
    assert.match(rows[0]!.next!, /payment refusal/);
    assert.match(rows[2]!.issue!, /dueDate/);
    assert.match(rows[3]!.issue!, /source/);
    for (const i of [4, 5]) assert.match(rows[i]!.issue!, /Repeated/);
    assert.match(rows[6]!.issue!, /exceeds/);
    const confirm = { lines: [2, 9], token };
    assert.ok("error" in await run(file, { lines: [2, 4], token }));
    assert.ok("error" in await run(file.replace("99", "98"), confirm));
    await assert.rejects(importCases(rpc, identity, target, due, file, confirm));
    await assert.rejects(importCases(rpc, { ...identity, organizationId: other }, target, day, file, confirm));
    assert.deepEqual(await run(file, confirm), { saved: 2 });
    assert.ok("error" in await run(file, confirm));
    const refreshed = await run();
    assert.ok("rows" in refreshed);
    assert.match(refreshed.rows[0]!.issue!, /Already/);
    assert.equal(refreshed.rows[1]!.issue, undefined);
    const otherScope = { ...identity, organizationId: other };
    const isolated = await importCases(rpc, otherScope, { ...target, ...otherScope }, day, file);
    assert.ok("rows" in isolated && !isolated.rows[0]!.issue);
    let list = await listCollectantCases(rpc, identity, null);
    while (list.next && !list.rows.some(r => r.reference === "INV-5")) {
      list = await listCollectantCases(rpc, identity, list.next);
    }
    const invoice = list.rows.find(r => r.reference === "INV-5");
    assert.ok(invoice);
    const stored = await service().getCase(invoice.id);
    assert.equal(stored!.state.contact, "objected");
    assert.equal(stored!.state.refusal!.amountMinor, 50075);
    assert.equal(stored!.state.policy.attempts, 0);
    assert.equal(stored!.state.approval, null);
  });

  it("rejects ambiguous files and rolls back a batch if a later source conflicts", async () => {
    const target = { ...identity, day, secret: crypto.randomUUID() };
    const header = "payer,reference,outstanding,currency,due\n";
    const line = "Bulk A,A,100,INR,2026-12-01\n";
    const csv = header + line + line.replace("Bulk A", "Bulk Z");
    for (const bad of [header, header + line.repeat(101), header + '"broken', header + line + ",",
      csv.replace("due", "currency"), csv.replace("due", "actorId")])
      assert.ok("error" in await importCases(rpc, identity, target, day, bad));
    const preview = await importCases(rpc, identity, target, day, csv);
    assert.ok("rows" in preview);
    const race: ReviewRpc = async input => {
      if (input.op === "import_cases") await service().submit({ ...enroll("race-import"),
        intake: { ...intake, payer: "Bulk Z", reference: "A" } });
      return rpc(input);
    };
    await assert.rejects(importCases(race, identity, target, day, csv, { token: preview.token, lines: [2, 3] }));
    const retry = await importCases(rpc, identity, target, day, csv);
    assert.ok("rows" in retry);
    assert.equal(retry.rows[0]!.issue, undefined);
    assert.match(retry.rows[1]!.issue!, /Already/);
  });

  it("imports a full 100-row template and detects duplicates across all pages", async () => {
    const target = { ...identity, day, secret: crypto.randomUUID() };
    const csv = ["payer,reference,outstanding,currency,due,blocker,payerEvidence,contactStatus,contactSource,refused,statement",
      ...Array.from({ length: 100 }, (_, i) => `Demo,${i},12.35,INR,2026-12-01,,Agreement,authorized,Email,,`)].join("\n");
    const preview = await importCases(rpc, identity, target, day, csv);
    assert.ok("rows" in preview && preview.rows.length === 100);
    const selection = { token: preview.token, lines: preview.rows.map(r => r.line) };
    assert.deepEqual(await importCases(rpc, identity, target, day, csv, selection), { saved: 100 });
    const retry = await importCases(rpc, identity, target, day, csv);
    assert.ok("rows" in retry && retry.rows.every(row => row.issue?.includes("Already")));
  });

  it("synchronizes only consented thread metadata and holds existing approvals until every item is reviewed", async () => {
    const { record, client, caseId, source, day: sentDay } = await deliveryFixture("gmail-review");
    await record();
    const sent = Date.parse(source.occurredAt);
    const now = new Date(sent + 4 * 86400000);
    const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const target = { ...identity, day: today, caseId, revision: 4 };
    const draft = (await readDraft(rpc, identity, (await client.getCase(caseId))!.state, today))!;
    const decision = { key: draft.key, version: draft.version, approved: true, body: draft.body };
    await reviewDraft(rpc, identity, target, today, decision);
    const grant = { ...identity, caseId, mailbox: "demo", threadId: "t1", sentId: source.messageId,
      version: "v1", permitted: true as const, scopes: ["https://www.googleapis.com/auth/gmail.metadata"], accessToken: "fixture-token" };
    const { role, ...binding } = grant;
    assert.equal(role, "member");
    const message = (id: string, labels: string[], header: string, offset = 0) => ({ id, labelIds: labels,
      threadId: "t1", internalDate: String(sent + offset), payload: { headers: [
        { name: id === source.messageId ? "Message-ID" : "In-Reply-To", value: header },
        { name: "Subject", value: "private-subject" }], body: { data: "private-body" } } });
    const messages = [message(source.messageId, ["SENT"], "<original>"),
      message("earlier", [], "<original>", -1000), message("draft", ["DRAFT"], "<original>"),
      message("unmatched", [], "<other>", 2000), message("incoming", [], "<original>", 1000)];
    let calls = 0;
    const transport: typeof fetch = async (url, init) => {
      calls++;
      const request = new URL(String(url));
      assert.equal(request.pathname, "/gmail/v1/users/me/threads/t1");
      assert.equal(request.searchParams.get("format"), "metadata");
      assert.deepEqual(request.searchParams.getAll("metadataHeaders"), ["Message-ID", "In-Reply-To"]);
      assert.equal(init?.method, "GET");
      return Response.json({ id: "t1", messages });
    };
    const sync = (resolve = async () => binding) => syncGmailThread(rpc, identity, caseId, resolve, transport, () => now);
    await assert.rejects(sync(async () => ({ ...binding, scopes: ["https://www.googleapis.com/auth/gmail.send"] })));
    await assert.rejects(sync(async () => ({ ...binding, organizationId: other })));
    await assert.rejects(sync(async () => ({ ...binding, sentId: "different" })));
    assert.equal(calls, 0);
    await assert.rejects(syncGmailThread(rpc, identity, caseId, async () => binding,
      async () => Response.json({ id: "different", messages })), /binding/);
    await assert.rejects(syncGmailThread(rpc, identity, caseId, async () => binding,
      async () => new Response(null, { status: 403 })), /unavailable/);
    let count = 0;
    await assert.rejects(sync(async () => ({ ...binding, version: String(count++) })), /permission/);
    assert.equal((await client.getCase(caseId))!.state.revision, 4);
    assert.deepEqual(await sync(), { added: 2, pending: 2 });
    assert.deepEqual(await sync(), { added: 0, pending: 2 });
    const pending = (await client.getCase(caseId))!;
    assert.doesNotMatch(JSON.stringify(pending.events), /fixture-token|private-body|private-subject|<original>|unmatched/);
    const state = pending.state;
    assert.equal(nextCollectantTask(state, today).kind, "review");
    assert.equal(composeDraft(state, today, org), null);
    assert.equal(state.policy.attempts, 1);
    assert.deepEqual(state.emails![0]!.replies, []);
    assert.deepEqual(state.pendingMail!.map(m => m.delivery), [4, null]);
    assert.ok(sentDay <= today);
    await assert.rejects(reviewDraft(rpc, identity, target, today, decision));
    const event = pending.events.at(-1)!;
    if (event.kind !== "command") assert.fail();
    await assert.rejects(client.submit(command(caseId, 5, event.command)), /supervised/);
    const reviewer = createCollectantService(postgresCollectantRepository(rpc), async () => identity, () => today);
    const [first, second] = state.pendingMail!;
    const date = (time: string) => new Date(time).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const review = { type: "history", mailKey: first!.key, replyTo: 4,
      entries: [{ kind: "refusal", quote: "We refuse to pay", amountMinor: 500, on: date(first!.receivedAt) }] };
    await assert.rejects(reviewer.submit(command(caseId, 5, { ...review, mailKey: second!.key })));
    const reviewed = await reviewer.submit(command(caseId, 5, review));
    assert.deepEqual(reviewed.state.emails![0]!.replies, [6]);
    assert.equal(reviewed.state.pendingMail!.length, 1);
    const note = { type: "history", mailKey: second!.key,
      entries: [{ kind: "note", quote: "Automated acknowledgement", on: date(second!.receivedAt) }] };
    await assert.rejects(reviewer.submit(command(caseId, 6, { ...note, replyTo: 4 })));
    const done = await reviewer.submit(command(caseId, 6, note));
    assert.equal(done.state.pendingMail!.length, 0);
    assert.match(nextCollectantTask(done.state, today).title, /refusal/);
    assert.equal(remainingCash(done.state), intake.cashDueMinor);
    assert.deepEqual(await sync(), { added: 0, pending: 0 });
    messages.push(message("newer", [], "<original>", 3000));
    assert.deepEqual(await sync(), { added: 1, pending: 1 });
    const latest = (await client.getCase(caseId))!.state;
    assert.equal(latest.refusal?.amountMinor, 500);
    assert.equal(latest.policy.attempts, 1);
    assert.equal(latest.emails![0]!.replies.length, 1);
  });

  it("isolates OAuth consent, protects stored credentials and cancels in-flight sync on disconnect", async t => {
    const settings = { COLLECTANT_GOOGLE_CLIENT_ID: "trial-client", COLLECTANT_GOOGLE_CLIENT_SECRET: "trial-secret",
      TOKEN_ENCRYPTION_KEY: crypto.randomUUID(), NEXT_PUBLIC_APP_URL: "https://demo.example" };
    for (const [k,v] of Object.entries(settings)) {
      const prior = process.env[k];
      process.env[k] = v;
      t.after(() => { if (prior === undefined) delete process.env[k]; else process.env[k] = prior; });
    }
    const { record, caseId, source, day: today } = await deliveryFixture("oauth-mail");
    await record();
    const target = { ...identity, caseId, day: today, revision: 4 };
    const metadata = "https://www.googleapis.com/auth/gmail.metadata";
    let incoming = "incoming";
    let granted = metadata, exchanges = 0, verifier = "";
    const transport: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.href === "https://oauth2.googleapis.com/token") {
        exchanges++;
        const body = new URLSearchParams(String(init?.body));
        if (body.get("grant_type") === "authorization_code") {
          assert.equal(body.get("code_verifier"), verifier);
          assert.equal(body.get("redirect_uri"), "https://demo.example/api/google/collectant/callback");
        } else assert.equal(body.get("refresh_token"), "mock-refresh");
        return Response.json({ token_type: "Bearer", access_token: "mock-access", scope: granted, refresh_token: "mock-refresh" });
      }
      assert.equal(url.origin, "https://gmail.googleapis.com");
      assert.equal(init?.method, "GET");
      if (url.pathname.endsWith("/profile")) return Response.json({ emailAddress: "user@example.test" });
      const sent = { id: source.messageId, threadId: "testthread", labelIds: ["SENT"] };
      if (url.pathname.endsWith("/messages/" + sent.id)) return Response.json(sent);
      assert.ok(url.pathname.endsWith("/threads/testthread"));
      const internalDate = String(Date.parse(source.occurredAt));
      return Response.json({ id: "testthread", messages: [{ ...sent, internalDate },
        { id: incoming, threadId: "testthread", internalDate, labelIds: ["INBOX"] }] });
    };
    const mailbox = mailboxService(rpc, identity, transport);
    const begin = async () => {
      const flow = await mailbox.begin();
      verifier = flow.verifier;
      const params = new URL(flow.url).searchParams;
      assert.equal(params.get("scope"), metadata);
      assert.equal(params.get("code_challenge_method"), "S256");
      assert.equal(params.get("access_type"), "offline");
      assert.ok(!flow.url.includes(verifier));
      return params.get("state")!;
    };
    const state = await begin();
    const elsewhere = mailboxService(rpc, { ...identity, organizationId: other }, transport);
    await assert.rejects(elsewhere.finish(state, verifier, "code"));
    await assert.rejects(mailbox.finish(state, "x".repeat(43), "code"));
    assert.equal(exchanges, 0);
    granted = metadata + " https://www.googleapis.com/auth/gmail.send";
    await assert.rejects(mailbox.finish(state, verifier, "code"), /permissions/);
    assert.equal(await mailbox.status(), null);
    granted = metadata;
    const valid = await begin();
    await mailbox.finish(valid, verifier, "code");
    await assert.rejects(mailbox.finish(valid, verifier, "code"));
    assert.equal(exchanges, 2);
    const status = (await mailbox.status())!;
    assert.equal(status.email, "user@example.test");
    assert.equal(await elsewhere.status(), null);
    const stored = JSON.stringify(await rpc({ op: "gmail_read", org, actor }));
    assert.doesNotMatch(stored, /mock-refresh|mock-access|user@example|trial-secret/);
    await assert.rejects(mailbox.sync(target, status.version, "unrelated"));
    assert.equal(exchanges, 2);
    let cancel = true;
    const racing: ReviewRpc = async input => {
      if (input.op === "append" && cancel) {
        cancel = false;
        await mailbox.disconnect(status.version);
      }
      return rpc(input);
    };
    await assert.rejects(mailboxService(racing, identity, transport).sync(target, status.version, source.messageId), /Connection changed/);
    assert.equal(await mailbox.status(), null);
    assert.equal((await service().getCase(caseId))!.state.revision, 4);
    const again = await begin();
    await mailbox.finish(again, verifier, "code");
    const fresh = (await mailbox.status())!;
    await assert.rejects(mailbox.disconnect(status.version));
    assert.deepEqual(await mailbox.sync(target, fresh.version, source.messageId), { added: 1, pending: 1 });
    const poll = (run: ReviewRpc = rpc) => checkScheduledThreads(run, identity.organizationId, today, transport);
    const toggle = (enabled: boolean) => mailbox.schedule(caseId, fresh.version, source.messageId, enabled);
    assert.equal(await mailbox.scheduled(caseId, fresh.version, source.messageId), false);
    assert.deepEqual(await poll(), { checked: 0, added: 0, failed: 0 });
    await toggle(true);
    incoming = "another";
    assert.deepEqual(await poll(async input => {
      if (input.op === "append") await toggle(false);
      return rpc(input);
    }), { checked: 0, added: 0, failed: 1 });
    assert.equal((await service().getCase(caseId))!.state.revision, 5);
    assert.deepEqual(await poll(), { checked: 0, added: 0, failed: 0 });
    await toggle(true);
    assert.deepEqual(await poll(), { checked: 1, added: 1, failed: 0 });
    assert.deepEqual(await poll(), { checked: 0, added: 0, failed: 0 });
    const inFlight = await begin();
    await mailbox.disconnect(fresh.version);
    await assert.rejects(mailbox.finish(inFlight, verifier, "code"));
    assert.equal(await mailbox.status(), null);
  });

  it("rolls back the entire event if plan validation fails and rechecks membership during commit", async () => {
    const broken: ReviewRpc = x => rpc(x.op === "append" ? { ...x, plan: {} } : x);
    await assert.rejects(service(org, broken).submit(enroll("rollback")), /Invalid review plan/);
    assert.equal(await service().getCase("rollback"), null);
    const revoked: ReviewRpc = async x => {
      if (x.op === "append") await db.exec(`reset role; update organization_members set revoked_at=now() where organization_id='${other}'; set role service_role`);
      return rpc(x);
    };
    await assert.rejects(service(other, revoked).submit(enroll("revoked")), /Workspace unavailable/);
    await assert.rejects(service(other).getCase("unique"), /Workspace unavailable/);
    await db.exec("set role authenticated");
    await assert.rejects(rpc({ op: "due", org, day: due }), /permission denied/);
    await assert.rejects(db.query("select * from collectant_private.events"), /permission denied/);
    await db.exec("set role service_role");
  });
});
