import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fitList } from "../retrieval";

/**
 * A read over the retrieval budget comes back "unavailable", which Ivo must
 * report as "couldn't read". For money questions that would be a wrong and
 * unhelpful answer, so large reads shrink to fit and say what they dropped.
 */
describe("money reads — payload budget", () => {
  it("drops trailing items until it fits, and says how many", () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ proposal: `Proposal ${i}`, payments: "x".repeat(400) }));
    const out = fitList({ note: "n" }, "schedules", items) as { schedules: unknown[]; omitted?: number };
    assert.ok(JSON.stringify(out).length <= 5600);
    assert.ok(out.schedules.length > 0 && out.schedules.length < 40);
    assert.equal(out.omitted, 40 - out.schedules.length);
    assert.equal((out.schedules[0] as { proposal: string }).proposal, "Proposal 0", "keeps the most important first");
  });
  it("leaves small reads alone", () => {
    const out = fitList({ note: "n" }, "schedules", [{ a: 1 }]) as { omitted?: number };
    assert.equal(out.omitted, undefined);
  });
});
