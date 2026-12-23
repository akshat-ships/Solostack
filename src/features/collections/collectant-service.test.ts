import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCollectantService, type CollectantRepository, type CollectantCommit, type CollectantHistoryRead } from "./collectant-service";
import { type CollectantScope } from "./collectant-journal";
import { type CollectantEvent } from "./collectant-command-schema";
import { collectantExamples } from "./collectant-workflow";

/** Test-only repository. Synchronous commit section simulates atomic CAS, not
 * proof of PostgreSQL locking, RLS, or cross-process concurrency. */
class TestRepository implements CollectantRepository {
  readonly rows = new Map<string, readonly CollectantEvent[]>();
  readonly heads = new Map<string, number>();
  readonly sources = new Set<string>();
  readonly membership = new Set(["org-a:actor-a", "org-b:actor-a", "org-a:actor-b"]);
  private check(s: CollectantScope) { if (!this.membership.has(`${s.organizationId}:${s.actorId}`)) throw new Error("Membership unavailable"); }
  async read(s: CollectantScope, id: string) { this.check(s); const key = `${s.organizationId}:${id}`; return { headRevision: this.heads.get(key) ?? 0, events: this.rows.get(key) ?? [] }; }
  async transact<T>(s: CollectantScope, id: string, plan: (current: CollectantHistoryRead) => { commit: CollectantCommit | null; result: T }): Promise<T> {
    this.check(s);
    const key = `${s.organizationId}:${id}`, before = this.rows.get(key) ?? [];
    const headRevision = this.heads.get(key) ?? 0;
    const { commit, result } = plan({ headRevision, events: before });
    if (commit) {
      const source = commit.sourceKey ? `${s.organizationId}:${commit.sourceKey}` : null;
      if (commit.expectedRevision !== headRevision || (source && this.sources.has(source))) throw new Error("Concurrent or duplicate source");
      this.rows.set(key, [...before, commit.event]);
      this.heads.set(key, commit.event.revision);
      if (source) this.sources.add(source);
    }
    return result;
  }
}
const today = "2026-12-06";
const scope = { organizationId: "org-a", actorId: "actor-a", role: "owner" };
const enrollment = { kind: "enroll", requestId: "enroll-1", caseId: "case-a", intake: collectantExamples(today)[0]!.intake };
const evidence = { kind: "command", requestId: "req-2", caseId: "case-a", command: { expectedRevision: 1, type: "evidence", kind: "obligor", reference: "sample agreement" } };
const setup = () => { const repo = new TestRepository(); return { repo, service: createCollectantService(repo, async () => scope, () => today) }; };

describe("Collectant scoped service contract", () => {
  it("scopes reads and writes, rechecks current membership and derives actor/date", async () => {
    const { repo, service } = setup();
    const first = await service.submit(enrollment);
    assert.equal(first.receipt.actorId, "actor-a"); assert.equal(first.receipt.on, today);
    const orgB = createCollectantService(repo, async () => ({ ...scope, organizationId: "org-b" }), () => today);
    assert.equal(await orgB.getCase("case-a"), null);
    await assert.rejects(() => orgB.submit(evidence));
    const viewer = createCollectantService(repo, async () => ({ ...scope, role: "viewer" }), () => today);
    await assert.rejects(() => viewer.getCase("case-a"));
    await assert.rejects(() => service.submit({ ...evidence, actorId: "actor-b" }));
    repo.membership.delete("org-a:actor-a");
    await assert.rejects(() => service.submit(evidence));
    await assert.rejects(() => service.getCase("case-a"));
    assert.equal(repo.rows.get("org-a:case-a")!.length, 1);
  });
  it("prevents duplicate source enrollment in one workspace and allows scoped source reuse", async () => {
    const { repo, service } = setup();
    await service.submit(enrollment);
    await assert.rejects(() => service.submit({ ...enrollment, caseId: "case-b", requestId: "enroll-2" }));
    assert.equal(await service.getCase("case-b"), null);
    const orgB = createCollectantService(repo, async () => ({ ...scope, organizationId: "org-b" }), () => today);
    await orgB.submit(enrollment);
    assert.equal(repo.sources.size, 2);
  });
  it("handles simultaneous retries and rejects stale competing commands without extra events", async () => {
    const { repo, service } = setup();
    await service.submit(enrollment);
    const results = await Promise.all([service.submit(evidence), service.submit(evidence)]);
    assert.equal(results.filter((r) => r.replayed).length, 1);
    assert.equal(repo.rows.get("org-a:case-a")!.length, 2);
    const base = { kind: "command", caseId: "case-a", command: { expectedRevision: 2, type: "contact", status: "authorized", reference: "sample contact" } };
    const competing = await Promise.allSettled([service.submit({ ...base, requestId: "req-a" }), service.submit({ ...base, requestId: "req-b" })]);
    assert.equal(competing.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal((await service.getCase("case-a"))!.state.revision, 3);
  });
  it("does not commit invalid transitions or fabricated completion", async () => {
    const { service, repo } = setup();
    await service.submit(enrollment);
    await assert.rejects(() => service.submit({ kind: "command", caseId: "case-a", requestId: "bad", command: { expectedRevision: 1, type: "complete", reference: "fabricated step" } }));
    assert.equal(repo.rows.get("org-a:case-a")!.length, 1);
    assert.equal((await service.getCase("case-a"))!.state.policy.attempts, 0);
  });
  it("reserves allocation-linked identifiers for the atomic allocation service", async () => {
    const { service } = setup();
    await service.submit(enrollment);
    await assert.rejects(() => service.submit({ ...evidence, requestId: "bank-allocation:fake" }), /Reserved/);
    await assert.rejects(() => service.submit({ kind: "command", caseId: "case-a", requestId: "manual", command: { expectedRevision: 1, type: "receipt", reference: "BANK-ALLOCATION:fake", amountMinor: 100, currency: "INR" } }), /Reserved/);
    assert.equal((await service.getCase("case-a"))!.state.revision, 1);
  });
  it("requires the supervised service even when the base case would allow approval", async () => {
    const { service } = setup();
    await service.submit(enrollment); await service.submit(evidence);
    await service.submit({ kind: "command", caseId: "case-a", requestId: "contact", command: { expectedRevision: 2, type: "contact", status: "authorized", reference: "sample contact" } });
    await assert.rejects(() => service.submit({ kind: "command", caseId: "case-a", requestId: "approval", command: { expectedRevision: 3, type: "approve", reference: "sample review" } }), /supervised/);
    await assert.rejects(() => service.submit({ ...evidence, requestId: "manual-intervention:fake" }), /supervised/);
    assert.equal((await service.getCase("case-a"))!.state.revision, 3);
  });
  it("fails closed if an event read omits the tail despite an internally consistent prefix", async () => {
    const { service, repo } = setup();
    await service.submit(enrollment);
    await service.submit(evidence);
    const stored = repo.rows.get("org-a:case-a")!;
    repo.rows.set("org-a:case-a", stored.slice(0, 1));
    await assert.rejects(() => service.getCase("case-a"), /Incomplete/);
    await assert.rejects(() => service.submit(evidence), /Incomplete/);
    assert.equal(repo.heads.get("org-a:case-a"), 2);
  });
});
