import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { summarizePilotCohort, type PilotCohortMember } from "./pilot-cohort";
import type { PilotOutcome } from "./pilot-outcomes";

const asOf = "2026-12-05T00:00:00Z";
const member = (id: string, patch: Partial<PilotCohortMember> = {}): PilotCohortMember => ({ id, organization_id: "org-a", invoice_id: id, enrolled_at: "2026-11-01T00:00:00Z", currency: "INR", initial_cash: 1000, ...patch });
const measured = (cash: number, currency = "INR", initialCash = 1000): PilotOutcome => ({ status: "measured", currency, initialCash, postEnrolmentCash: cash, windows: [{ days: 14, mature: true, cash }, { days: 30, mature: true, cash }, { days: 60, mature: false, cash: null }] });

describe("retained pilot cohort reporting", () => {
  it("keeps deleted, cancelled and missing outcomes in the original denominator", () => {
    const rows = [member("paid"), member("deleted", { invoice_id: null }), member("cancelled"), member("missing")];
    const outcomes = new Map<string, PilotOutcome>([["paid", measured(500)], ["cancelled", { status: "unavailable", reason: "cancelled", currency: "INR", initialCash: 1000 }]]);
    const [r] = summarizePilotCohort(rows, outcomes, "org-a", asOf);
    assert.deepEqual({ enrolled: r.enrolledCases, measured: r.measuredCases, unavailable: r.unavailableCases, detached: r.detachedCases, cancelled: r.cancelledCases, original: r.initialCash, cash: r.observedCash }, { enrolled: 4, measured: 1, unavailable: 3, detached: 1, cancelled: 1, original: 4000, cash: 500 });
    assert.deepEqual(r.windows[0], { days: 14, matureCases: 4, measuredCases: 1, initialCash: 4000, observedCash: 500, unavailableInitialCash: 3000, observedShare: null });
  });
  it("does not include immature cases in mature denominators and displays zero only when measured", () => {
    const rows = [member("older"), member("recent", { enrolled_at: "2026-12-01T00:00:00Z" })];
    const [r] = summarizePilotCohort(rows, new Map([["older", measured(0)]]), "org-a", asOf);
    assert.equal(r.initialCash, 2000);
    assert.equal(r.observedCash, 0);
    assert.deepEqual(r.windows[0], { days: 14, matureCases: 1, measuredCases: 1, initialCash: 1000, observedCash: 0, unavailableInitialCash: 0, observedShare: 0 });
    assert.equal(r.windows[2].matureCases, 0);
    assert.equal(r.windows[2].observedShare, null);
    assert.equal(r.windows[2].observedCash, null);
  });
  it("reports separate currency denominators and weighted shares only if all mature outcomes are known", () => {
    const rows = [member("first"), member("second", { initial_cash: 3000 }), member("usd", { currency: "USD", initial_cash: 100 })];
    const outcomes = new Map([["first", measured(500)], ["second", measured(1500, "INR", 3000)], ["usd", measured(50, "USD", 100)]]);
    const [inr, usd] = summarizePilotCohort(rows, outcomes, "org-a", asOf);
    assert.equal(inr.currency, "INR"); assert.equal(inr.initialCash, 4000); assert.equal(inr.windows[0].observedShare, 0.5);
    assert.equal(usd.currency, "USD"); assert.equal(usd.initialCash, 100); assert.equal(usd.windows[0].observedShare, 0.5);
  });
  it("treats inconsistent outcome amounts or currency as unavailable", () => {
    for (const outcome of [measured(100, "EUR"), measured(100, "INR", 2000), measured(1001)]) {
      const [r] = summarizePilotCohort([member("first")], new Map([["first", outcome]]), "org-a", asOf);
      assert.equal(r.measuredCases, 0); assert.equal(r.observedCash, null); assert.equal(r.windows[0].observedShare, null);
    }
  });
  it("rejects cross-tenant, duplicate and future enrolments rather than double counting", () => {
    for (const rows of [[member("a", { organization_id: "org-b" })], [member("a"), member("a")], [member("a"), member("b", { invoice_id: "a" })], [member("future", { enrolled_at: "2026-12-06T00:00:00Z" })]]) assert.throws(() => summarizePilotCohort(rows, new Map(), "org-a", asOf));
  });
});
