import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { interpretReply, reviewedReply } from "./collectant-reply";
import { collectantExamples, remainingCash, transitionCollectant } from "./collectant-workflow";
import { reviewerSampleCandidates } from "./collectant-reviewer-ai";
import { assessSpecialistDemo, reviewedSampleEvidence } from "./collectant-specialist-demo";

const day = "2026-12-18", state = collectantExamples(day)[0]!;
const scope = { organizationId: "org-a", actorId: "user-a", role: "member" };
const target = { ...scope, day, caseId: state.id, revision: state.revision };
const access = async () => ({ scope, day, state });
const allow = async () => true;
const refusal = { kind: "refusal_reported", sourceId: "reply", quote: "We will not pay this invoice." } as const;
const response = { status: "candidates", candidates: [refusal] };
const fields = { amount: "", date: "", replyTo: "" };

describe("Collectant reply review", () => {
  it("keeps case data out of the request and requires consent, access and budget", async () => {
    let calls = 0;
    const fake = async () => { calls++; return response; };
    for (const [text, consent] of [[refusal.quote, false], ["Email me at test@example.org", true]] as const) {
      assert.equal((await interpretReply(target, text, consent, access, allow, fake)).ok, false);
    }
    assert.equal((await interpretReply(target, refusal.quote, true, access, async () => false, fake)).ok, false);
    for (const change of [{ organizationId: "other" }, { actorId: "other" }, { day: "2026-12-19" }, { revision: 2 }]) {
      assert.equal((await interpretReply({ ...target, ...change }, refusal.quote, true, access, allow, fake)).ok, false);
    }
    assert.equal(calls, 0);
    const result = await interpretReply(target, refusal.quote, true, access, allow, async messages => {
      assert.deepEqual(JSON.parse(messages[1]!.content), { messages: [{ id: "reply", speaker: "payer", text: refusal.quote }] });
      return response;
    });
    assert.deepEqual(result, { ok: true, candidates: [refusal] });
    assert.equal(state.refusal, undefined);
  });

  it("discards results after a concurrent edit or loss of access", async () => {
    for (const changed of [null, { scope, day, state: { ...state, revision: 2 } }]) {
      let stale = false;
      const preview = await interpretReply(target, refusal.quote, true, async () => stale ? changed : access(), allow,
        async () => { stale = true; return response; });
      assert.equal(preview.ok, false);
    }
  });

  it("rejects invented quotes, provider failures and attempted workflow commands", async () => {
    for (const output of [null, { status: "candidates", candidates: [{ ...refusal, quote: "They refused" }] },
      { status: "candidates", candidates: [{ ...refusal, action: "approve" }] }, { status: "abstain", reason: "ambiguous" }]) {
      assert.equal((await interpretReply(target, refusal.quote, true, access, allow, async () => output)).ok, false);
    }
  });

  it("requires a reviewed refusal amount and holds unconfirmed refusal evidence", () => {
    assert.throws(() => reviewedReply(state, day, refusal, fields));
    assert.throws(() => reviewedReply(state, day, refusal, { ...fields, amount: "999999" }));
    const command = reviewedReply(state, day, refusal, { ...fields, amount: "48500" });
    const next = transitionCollectant(state, command, day);
    assert.equal(next.refusal?.amountMinor, remainingCash(state));
    assert.equal(remainingCash(next), remainingCash(state));
    const rows = reviewerSampleCandidates(state, "full-refusal", response);
    const plan = assessSpecialistDemo(state, day, [...reviewedSampleEvidence(state), rows[0]!.evidence],
      { scenario: "off", amountMinor: 1, claimMinor: null, currency: "INR" });
    assert.ok(plan.reviewer.issues.some(i => i.code === "refusal_reported" && i.severity === "hold"));
  });

  it("never turns a transfer claim into a receipt or converts a relative date", () => {
    const payment = { kind: "payment_claim", quote: "We sent INR 500 yesterday", sourceId: "reply", dateText: "yesterday", amountText: "INR 500" } as const;
    const next = transitionCollectant(state, reviewedReply(state, day, payment, fields), day);
    assert.equal(next.pendingClaim, payment.quote);
    assert.equal(next.receipts.length, 0);
    const promise = { ...payment, kind: "promise_candidate", quote: "We will pay INR 500 tomorrow", dateText: "tomorrow" } as const;
    assert.throws(() => reviewedReply(state, day, promise, { ...fields, amount: "500" }));
    assert.equal(reviewedReply(state, day, promise, { ...fields, amount: "500", date: "2026-12-19" }).type, "promise");
  });
});
