import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { appendCollectantRequest, replayCollectantJournal } from "./collectant-journal";
import { collectantExamples, hasCurrentApproval, remainingCash } from "./collectant-workflow";
import { previewCheckpoint, restorePreview, reviewQueue, sampleScope } from "./collectant-preview-store";

const today = "2026-12-17";
const scope = "sample-user-and-workspace";
function setup(index = 0) {
  const { id, intake } = collectantExamples(today)[index]!;
  let journal = appendCollectantRequest([], { kind: "enroll", caseId: id, requestId: "start", intake }, sampleScope, today);
  const add = (body: object) => {
    const expectedRevision = journal.state.revision;
    journal = appendCollectantRequest(journal.events, {
      kind: "command", requestId: String(expectedRevision), caseId: id,
      command: { expectedRevision, reference: "demo-" + expectedRevision, ...body },
    }, sampleScope, today);
  };
  const checkpoint = () => previewCheckpoint(scope, { today, journals: { [id]: journal.events } });
  const restore = (on: string) => {
    const { data } = restorePreview(JSON.parse(JSON.stringify(checkpoint())), scope, on);
    return replayCollectantJournal(data.journals[id]!, sampleScope.organizationId, id).state;
  };
  return { add, checkpoint, restore };
}

describe("Browser preview recovery and review scheduling", () => {
  it("rejects a different scope, truncated history, duplicate cases and future or foreign events", () => {
    const { add, checkpoint } = setup();
    add({ type: "refusal", amountMinor: 100 });
    assert.throws(() => restorePreview(checkpoint(), "other", today));
    for (const corrupt of [
      (s: ReturnType<typeof checkpoint>) => s.cases[0]!.events.pop(),
      (s: ReturnType<typeof checkpoint>) => s.cases.push(s.cases[0]!),
      (s: ReturnType<typeof checkpoint>) => Object.assign(s.cases[0]!.events[1]!, { actorId: "foreign" }),
      (s: ReturnType<typeof checkpoint>) => Object.assign(s.cases[0]!.events[1]!, { on: "2026-12-20" }),
      (s: ReturnType<typeof checkpoint>) => Object.assign(s, { today: "2026-02-30" }),
    ]) {
      const saved = checkpoint();
      corrupt(saved);
      assert.throws(() => restorePreview(saved, scope, today));
    }
  });

  it("restores forward without moving a simulation backwards or extending an approval", () => {
    const { add, restore, checkpoint } = setup();
    add({ type: "evidence", kind: "obligor" });
    add({ type: "contact", status: "authorized" });
    add({ type: "approve" });
    assert.equal(restorePreview(checkpoint(), scope, "2026-12-01").data.today, today);
    const after = restorePreview(checkpoint(), scope, "2026-12-18");
    assert.equal(after.data.today, "2026-12-18");
    assert.equal(hasCurrentApproval(restore(today), today), true);
    assert.equal(hasCurrentApproval(restore(after.data.today), after.data.today), false);
  });

  it("catches up once on a missed promise and cancels its review on a payment report", () => {
    const { add, restore } = setup();
    add({ type: "evidence", kind: "obligor" });
    add({ type: "contact", status: "authorized" });
    add({ type: "promise", amountMinor: 1500, date: "2026-12-19" });
    const later = "2026-12-23";
    const before = reviewQueue([restore(today)], today);
    assert.equal(before[0]!.ready, false);
    assert.equal(before[0]!.due, "2026-12-20");
    const due = reviewQueue([restore(later)], later);
    assert.equal(due.length, 1);
    assert.equal(due[0]!.due, "2026-12-20");
    assert.equal(due[0]!.task.action, "follow_up_commitment");
    assert.deepEqual(due, reviewQueue([restore(later)], later));
    add({ type: "claim", status: "reported" });
    const changed = reviewQueue([restore(later)], later);
    assert.equal(changed.length, 1);
    assert.equal(changed[0]!.task.action, "verify_claim");
    assert.equal(changed[0]!.due, today);
  });

  it("orders referral checks and removes closed cases without dropping unpaid balances", () => {
    const a = setup(), b = setup(1);
    a.add({ type: "refer", owner: "A", reviewOn: "2026-12-30" });
    b.add({ type: "refer", owner: "B", reviewOn: "2026-12-22" });
    const queue = () => reviewQueue([a.restore(today), b.restore(today)], today);
    assert.deepEqual(queue().map(x => x.id), ["demo-2", "demo-1"]);
    b.add({ type: "close", reason: "unresolved" });
    assert.equal(queue().length, 1);
    assert.equal(remainingCash(b.restore(today)), 7200000);
    a.add({ type: "pause", paused: true });
    assert.deepEqual(queue(), []);
  });
});
