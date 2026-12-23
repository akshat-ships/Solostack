import { it } from "node:test";
import assert from "node:assert/strict";
import { historyEntries, suggestHistory, type HistoryEntry } from "./collectant-conversation";
import { appendCollectantRequest, replayCollectantJournal } from "./collectant-journal";
import { nextCollectantTask, remainingCash, transitionCollectant } from "./collectant-workflow";

const scope = { actorId: "operator", organizationId: "studio", role: "member" };
const today = "2026-12-18", on = "2026-12-17";
const first = appendCollectantRequest([], {
  kind: "enroll", caseId: "inv", requestId: "start", intake: {
    payer: "Demo", reference: "INV", currency: "INR", dueDate: "2026-12-01", cashDueMinor: 3500000,
    blocker: "unknown", payerEvidence: "Contract", initialContact: { status: "authorized", reference: "Email" },
  },
}, scope, today);
function save(entries: HistoryEntry[]) {
  return appendCollectantRequest(first.events, { kind: "command", requestId: "review", caseId: "inv",
    command: { type: "history", expectedRevision: 1, reference: "Reviewed excerpts", entries } }, scope, today);
}
const reminder = { kind: "reminder", on, quote: "Me: Following up" } as const;
const refusal = { kind: "refusal", on, quote: "Payer: We will not pay", amountMinor: 3500000 } as const;
const promise = { kind: "promise", on, quote: "Payer: We will pay", date: "2026-12-21", amountMinor: 3500000 } as const;

it("suggests local classifications without assuming an unknown speaker or a conditional promise", () => {
  const rows = suggestHistory([
    on + " Me: Following up on this payment.",
    on + " Client: We will pay if approved.",
    "We will pay tomorrow.",
    "Payer: We will not pay. Stop contacting us.",
    "Seller: You said you paid.",
    "Payer: We have paid.",
    "Client: Awaiting approval.",
    "Payer: We will pay on Friday.",
  ].join("\n"));
  assert.deepEqual(rows.map(r => r.choice), ["reminder", "", "", "objection", "refusal", "", "claim", "approval_pending", "promise"]);
  assert.equal(rows[0]!.on, on);
  assert.ok(rows.every(r => !r.amount && !r.date));
  assert.throws(() => suggestHistory("Line\n".repeat(31)));
});

it("retains original dates while saving a refusal, objection and payment claim in a single revision", () => {
  const entries: HistoryEntry[] = [reminder, refusal, { kind: "objection", on, quote: "Do not contact us" },
    { kind: "claim", on: today, quote: "Payment was sent" }];
  const result = save(entries);
  assert.equal(result.state.revision, 2);
  assert.equal(result.state.refusal?.on, on);
  assert.equal(result.state.contact, "objected");
  assert.equal(result.state.pendingClaim, "Payment was sent");
  assert.equal(remainingCash(result.state), 3500000);
  assert.equal(nextCollectantTask(result.state, today).action, "verify_claim");
  assert.equal(result.state.audit[1]!.on, today);
  assert.deepEqual(result.state.audit[1]!.entries, entries);
  assert.deepEqual(replayCollectantJournal(result.events, "studio", "inv").state, result.state);
  const cleared = transitionCollectant(result.state, { type: "claim", status: "resolved_no_payment", reference: "Checked", expectedRevision: 2 }, today);
  assert.match(nextCollectantTask(cleared, today).title, /refusal/);
  assert.throws(() => transitionCollectant(cleared, { type: "contact", status: "authorized", reference: "Changed", expectedRevision: 3 }, today));
});

it("counts prior reminders against cooldown and attempt limits without fabricating deliveries", () => {
  const single = save([reminder]).state;
  assert.equal(nextCollectantTask(single, today).reviewOn, "2026-12-20");
  assert.equal(single.emails, undefined);
  const three = save(["2026-12-01", "2026-12-08", on].map(date => ({ ...reminder, on: date }))).state;
  assert.equal(three.policy.attempts, 3);
  assert.equal(nextCollectantTask(three, today).kind, "review");
  assert.throws(() => transitionCollectant(single, { type: "history", expectedRevision: 2,
    reference: "Review again", entries: [reminder] }, today));
});

it("preserves old promises as context and allows only a current confirmed commitment", () => {
  const state = save([{ kind: "note", on, quote: "Original promise was for last week" }, promise]).state;
  assert.equal(nextCollectantTask(state, today).reviewOn, "2026-12-22");
  assert.equal(remainingCash(state), 3500000);
  assert.throws(() => save([{ ...promise, date: on }]));
  assert.throws(() => save([refusal, promise]));
  assert.throws(() => save([reminder, { ...refusal, amountMinor: 3500001 }]));
  assert.throws(() => save([{ ...reminder, on: today }, refusal]));
  assert.throws(() => save([{ ...reminder, on: "2026-12-19" }]));
  assert.equal(first.state.policy.attempts, 0);
});

it("rejects receipt, permission, authority and private identifier fields", () => {
  assert.equal(historyEntries.safeParse([{ ...reminder, quote: "Payer: Following up" }]).success, false);
  assert.equal(historyEntries.safeParse([{ ...refusal, quote: "Me: They refuse to pay" }]).success, false);
  assert.equal(historyEntries.safeParse([{ ...reminder, quote: "2026-12-01 Me: Reminder" }]).success, false);
  for (const extra of [{ kind: "receipt" }, { authorized: true }, { kind: "approve" },
    { quote: "Contact billing@example.com" }, { quote: "Account number 1234567890" }])
    assert.equal(historyEntries.safeParse([{ ...reminder, ...extra }]).success, false);
});
