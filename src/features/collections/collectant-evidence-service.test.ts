import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCollectantEvidenceService, type CollectantEvidenceRepository } from "./collectant-evidence-service";
import type { EvidenceJournalEvent, EvidenceJournalRequest } from "./collectant-evidence-journal";
import type { CollectantScope } from "./collectant-journal";

const scope: CollectantScope = { organizationId: "org-a", actorId: "actor-a", role: "owner" };
const request: EvidenceJournalRequest = { caseId: "case-a", requestId: "register-a", expectedCaseRevision: 1, expectedEvidenceRevision: 0, command: { kind: "register", evidence: { id: "ev-a", organizationId: "org-a", caseId: "case-a", recordedAtRevision: 1, sourceReference: "source-a", sourceKind: "agreement", reviewState: "candidate", fact: { kind: "obligor", payer: "Sample payer" } } } };

/** In-memory contract fixture only, no proof of real DB locking/authorization. */
function setup() {
  let events: EvidenceJournalEvent[] = [], caseHead = 1, member = true, authorized = true;
  const check = (s: CollectantScope, id: string) => member && s.organizationId === "org-a" && id === "case-a";
  const repository: CollectantEvidenceRepository = {
    async read(s, id) { return check(s, id) ? { caseHead, evidenceHead: events.length, events } : null; },
    async transact(s, id, plan) {
      if (!check(s, id)) throw new Error("Unavailable");
      const { commit, result } = plan({ caseHead, evidenceHead: events.length, events }, () => authorized);
      if (commit) {
        if (commit.expectedCaseRevision !== caseHead || commit.expectedEvidenceRevision !== events.length) throw new Error("Stale");
        events = [...events, commit.event];
      }
      return result;
    },
  };
  return { repository, service: createCollectantEvidenceService(repository, async () => scope, () => "2026-12-06"), setMember: (value: boolean) => { member = value; }, setAuthorized: (value: boolean) => { authorized = value; }, advance: () => { caseHead++; } };
}

describe("scoped evidence service contract", () => {
  it("requires authoritative source/review permission before any append", async () => {
    const { service, setAuthorized } = setup();
    setAuthorized(false); await assert.rejects(() => service.submit(request), /authority/);
    assert.equal((await service.getEvidence("case-a"))!.revision, 0);
    setAuthorized(true); await service.submit(request);
    setAuthorized(false);
    await assert.rejects(() => service.submit({ ...request, requestId: "confirm", expectedEvidenceRevision: 1, command: { kind: "confirm", evidenceId: "ev-a", reviewReference: "review" } }), /authority/);
    assert.equal((await service.getEvidence("case-a"))!.activeEvidence[0]!.reviewState, "candidate");
  });
  it("rejects stale cases and unavailable membership; exact retries are not new writes", async () => {
    const { service, setMember, advance } = setup();
    await service.submit(request); advance();
    assert.equal((await service.submit(request)).replayed, true);
    await assert.rejects(() => service.submit({ ...request, requestId: "stale", expectedEvidenceRevision: 1, command: { kind: "confirm", evidenceId: "ev-a", reviewReference: "review" } }), /changed/);
    setMember(false); await assert.rejects(() => service.submit(request));
    assert.equal(await service.getEvidence("case-a"), null);
  });
});
