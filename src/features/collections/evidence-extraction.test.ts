import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractCollectionEvidence, validateExtraction, type EvidenceExtractor } from "./evidence-extraction";
import { COLLECTION_EVIDENCE_FIXTURES } from "./evidence-fixtures";
import { runCollectionEvidenceBenchmark, scoreCollectionExtraction } from "./evidence-benchmark";

const fixture = COLLECTION_EVIDENCE_FIXTURES.find((f) => f.id === "explicit-promise")!;
const quote = "We will transfer ₹25,000 on 12 December.";
const candidate = { kind: "promise_candidate", sourceId: "m1", quote, amountText: "₹25,000", dateText: "12 December" };
const result = (value: unknown) => ({ status: "candidates", candidates: [value] });

describe("collection extraction boundary", () => {
  it("accepts literal unverified claims without normalizing dates or money", () => {
    assert.deepEqual(validateExtraction(fixture.conversation, result(candidate)), fixture.expected);
    const relative = COLLECTION_EVIDENCE_FIXTURES.find((f) => f.id === "relative-date")!;
    assert.deepEqual(validateExtraction(relative.conversation, relative.expected), relative.expected);
  });
  it("rejects fabricated evidence, source IDs, currency/date normalization and duplicate candidates", () => {
    for (const value of [{ ...candidate, quote: "We already paid." }, { ...candidate, sourceId: "other" }, { ...candidate, amountText: "25000 INR" }, { ...candidate, dateText: "2026-12-12" }]) assert.deepEqual(validateExtraction(fixture.conversation, result(value)), { status: "rejected", reason: "ungrounded_output" });
    assert.deepEqual(validateExtraction(fixture.conversation, { status: "candidates", candidates: [candidate, candidate] }), { status: "rejected", reason: "ungrounded_output" });
  });
  it("rejects verified-payment events, contact verification, authority fields and actions", () => {
    for (const value of [{ kind: "payment_verified", sourceId: "m1", quote }, { kind: "contact_verified", sourceId: "m1", quote }, { ...candidate, actorId: "someone" }, { ...candidate, action: "send" }]) assert.deepEqual(validateExtraction(fixture.conversation, result(value)), { status: "rejected", reason: "invalid_output" });
  });
  it("rejects older-message evidence and abstains without a payer reply", async () => {
    const retracted = COLLECTION_EVIDENCE_FIXTURES.find((f) => f.id === "retraction")!;
    assert.deepEqual(validateExtraction(retracted.conversation, result({ ...candidate, sourceId: "m0", quote: "We will pay INR 8,000 on Friday.", amountText: "INR 8,000", dateText: "Friday" })), { status: "rejected", reason: "ungrounded_output" });
    const operator = COLLECTION_EVIDENCE_FIXTURES.find((f) => f.id === "operator-only")!;
    let called = false;
    assert.deepEqual(await extractCollectionEvidence(operator.conversation, async () => { called = true; return null; }), operator.expected);
    assert.equal(called, false);
  });
  it("limits input length and treats provider failures as unavailable, not evidence", async () => {
    assert.deepEqual(await extractCollectionEvidence({ messages: [{ id: "m1", speaker: "payer", text: "x".repeat(2001) }] }, async () => { throw new Error("must not run"); }), { status: "rejected", reason: "invalid_input" });
    assert.deepEqual(await extractCollectionEvidence(fixture.conversation, async () => null), { status: "unavailable", reason: "provider_unavailable" });
    assert.deepEqual(await extractCollectionEvidence(fixture.conversation, async () => { throw new Error("offline"); }), { status: "unavailable", reason: "provider_unavailable" });
  });
});

describe("synthetic collection extraction benchmark", () => {
  it("validates the fixture annotations and scoring harness using an oracle, not a model", async () => {
    const oracle: EvidenceExtractor = async (messages) => COLLECTION_EVIDENCE_FIXTURES.find((f) => JSON.stringify(f.conversation) === messages[1]?.content)?.expected ?? null;
    const report = await runCollectionEvidenceBenchmark(oracle);
    assert.equal(report.cases.length, 24);
    assert.equal(report.exactCaseRate, 1);
    assert.equal(report.precision, 1);
    assert.equal(report.recall, 1);
    assert.equal(report.fieldExactRecall, 1);
  });
  it("counts provider outages and invalid output as failures and scores literal-field mismatch separately", async () => {
    const report = await runCollectionEvidenceBenchmark(async () => null);
    assert.equal(report.totals.unavailable, 23);
    assert.equal(report.recall, 0);
    assert.equal(report.precision, null);
    const actual = validateExtraction(fixture.conversation, result({ ...candidate, dateText: null }));
    const score = scoreCollectionExtraction(fixture, actual);
    assert.equal(score.truePositives, 1);
    assert.equal(score.matchedFields, 0);
    assert.equal(score.exact, false);
  });
});
