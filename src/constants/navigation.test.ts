import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { navGroupsFor } from "./navigation";

const titles = (p: Parameters<typeof navGroupsFor>[0]) => navGroupsFor(p).flatMap((g) => g.items.map((i) => i.title));

describe("persona sidebar", () => {
  it("keeps today's layout for accounts without a persona", () => {
    assert.ok(titles(null).includes("Organizations"));
  });
  it("solo freelancers don't see organizations", () => {
    assert.ok(!titles("freelancer").includes("Organizations"));
    assert.ok(!titles("freelancer").includes("Team"));
  });
  it("agencies get Team", () => {
    assert.ok(titles("agency").includes("Team"));
  });
  it("creators get the barter log and lose projects/time", () => {
    const t = titles("creator");
    assert.ok(t.includes("Barter log"));
    assert.ok(!t.includes("Projects") && !t.includes("Time"));
  });
  it("every persona can reach invoices and settings-free core", () => {
    for (const p of ["freelancer", "agency", "creator", "services", null] as const) {
      assert.ok(titles(p).includes("Invoices"), String(p));
      assert.ok(titles(p).includes("Dashboard"), String(p));
    }
  });
});
