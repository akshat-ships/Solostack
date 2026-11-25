import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import { HIGH_RISK, IVO_TOOL_REGISTRY } from "../tool-registry";
import { MONEY_ACTIONS, moneyActionRequestSchema } from "../money-action-types";

/**
 * Track 4.2: Ivo can act on money and compliance records — but only through
 * a previewed card the user approves. These pin the properties that make
 * that safe.
 */
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f: string) => readFileSync(path.join(dir, f), "utf8");
const PREPARE = read("money-actions.ts");
const TOOLS = read("tool-actions.ts");
const AGENT = read("agent.ts");

describe("money actions — approval policy", () => {
  it("declares every action, all approval-gated and re-verified", () => {
    for (const a of MONEY_ACTIONS) {
      const spec = IVO_TOOL_REGISTRY[a];
      assert.ok(spec, `${a} must be declared`);
      assert.equal(spec.requiresApproval, true, a);
      assert.equal(spec.verifyByReread, true, a);
    }
  });

  it("classes money movement and client delivery as high risk", () => {
    for (const a of ["payment_claim.confirm", "credit_note.issue"] as const) assert.equal(IVO_TOOL_REGISTRY[a].risk, "financial", a);
    assert.equal(IVO_TOOL_REGISTRY["milestone.invoice"].risk, "external_delivery");
    for (const a of ["payment_claim.confirm", "credit_note.issue", "milestone.invoice"] as const) assert.ok(HIGH_RISK.has(IVO_TOOL_REGISTRY[a].risk));
  });

  it("runs every action through the approval runner", () => {
    for (const a of MONEY_ACTIONS) {
      assert.match(TOOLS, new RegExp(`runApprovedStatusTool\\(\\s*"${a.replace(".", "\\.")}"`), a);
    }
  });

  it("offers the model exactly the declared actions", () => {
    const enumMatch = AGENT.match(/name: "propose_money_action"[\s\S]*?enum: \[([^\]]+)\]/);
    assert.ok(enumMatch);
    const offered = [...enumMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual(offered, [...MONEY_ACTIONS].sort());
  });
});

describe("money actions — preparation is read-only", () => {
  it("never writes while preparing a card", () => {
    assert.doesNotMatch(PREPARE, /\.(insert|update|upsert|delete|rpc)\(/);
  });

  it("rejecting a report from Ivo never emails the client", () => {
    assert.match(TOOLS, /notifyClient: "false"/);
  });

  it("scopes repeat approvals to the card, not the record", () => {
    assert.match(TOOLS, /\+ \(parsed\.data\.approvalId \? `:\$\{parsed\.data\.approvalId\}` : ""\)/);
  });
});

describe("money actions — request validation", () => {
  it("rejects made-up ids and unknown actions", () => {
    assert.equal(moneyActionRequestSchema.safeParse({ action: "payment_claim.confirm", entityId: "INV-12", params: {} }).success, false);
    assert.equal(moneyActionRequestSchema.safeParse({ action: "invoice.delete", entityId: "11111111-1111-1111-1111-111111111111", params: {} }).success, false);
    assert.equal(
      moneyActionRequestSchema.safeParse({ action: "credit_note.issue", entityId: "11111111-1111-1111-1111-111111111111", params: { creditReason: "because" } }).success,
      false,
    );
    assert.equal(moneyActionRequestSchema.safeParse({ action: "invoice.reminders_pause", entityId: "11111111-1111-1111-1111-111111111111" }).success, true);
  });
});

describe("money brief (Track 4.3) — never acts on its own", () => {
  const CARD = read("components/money-brief-card.tsx");
  const BRIEF = read("money-brief.ts");
  it("the brief card can only open Ivo, never call an action", () => {
    assert.doesNotMatch(CARD, /tool-actions|money-actions"|runMoneyAction|prepareMoneyAction/);
    assert.match(CARD, /openIvoMoneyAction\(action\.request\)/);
  });
  it("the brief builder is pure (no I/O)", () => {
    assert.doesNotMatch(BRIEF, /supabase|server-only|fetch\(/);
  });
});
