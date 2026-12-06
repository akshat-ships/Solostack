import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canAccessEvidencePreview, previewRedactedReply, samePreviewSnapshot, validatePreviewReply, type PreviewAccess } from "./evidence-preview-policy";
import { structuredJsonModelCandidates } from "@/features/ai-workflows/groq";
import { newCollectionCase } from "./case-policy";
import type { ReviewSnapshot } from "./review-queue";

const access: PreviewAccess = { orgId: "org-a", role: "owner", pilotAllowlist: "org-a", previewAllowlist: "org-a", configuredModel: "approved-model", approvedModel: "approved-model", providerConfigured: true, rateLimitConfigured: true };

describe("collection evidence preview guard", () => {
  it("requires both workspace allowlists, operator role, exact model approval and provider/rate configuration", () => {
    assert.equal(canAccessEvidencePreview(access), true);
    for (const patch of [{ orgId: "org-b" }, { role: "viewer" }, { role: "accountant" }, { pilotAllowlist: undefined }, { previewAllowlist: undefined }, { configuredModel: "new-model" }, { approvedModel: undefined }, { providerConfigured: false }, { rateLimitConfigured: false }]) assert.equal(canAccessEvidencePreview({ ...access, ...patch }), false);
  });
  it("rejects missing permission, oversized input and obvious unredacted identifiers", () => {
    assert.deepEqual(validatePreviewReply("Finance is waiting.", false), { ok: false, reason: "consent_required" });
    for (const text of ["", "x".repeat(2001)]) assert.deepEqual(validatePreviewReply(text, true), { ok: false, reason: "invalid_length" });
    for (const text of ["Email person@example.test", "Call +91 99999 99999", "pay at example@upi", "https://example.test/invoice", "Account number 123456789012", "Reference UTR 1234", "OTP below"]) assert.deepEqual(validatePreviewReply(text, true), { ok: false, reason: "sensitive_text" });
    assert.deepEqual(validatePreviewReply(" We will pay ₹25,000 on Friday. ", true), { ok: true, text: "We will pay ₹25,000 on Friday." });
  });
  it("does not call a model for rejected input and sends only the redacted excerpt for valid input", async () => {
    let calls = 0;
    const result = await previewRedactedReply("person@example.test", true, async () => { calls++; return null; });
    assert.equal(result.ok, false); assert.equal(calls, 0);
    const text = "The finance head has not approved payment.";
    const preview = await previewRedactedReply(text, true, async (messages) => {
      calls++;
      assert.deepEqual(JSON.parse(messages[1]!.content), { messages: [{ id: "reply", speaker: "payer", text }] });
      return { status: "candidates", candidates: [{ kind: "blocker_reported", blocker: "approval_pending", sourceId: "reply", quote: text }] };
    });
    assert.equal(calls, 1); assert.equal(preview.ok, true); assert.equal(preview.extraction?.status, "candidates");
  });
  it("disables unapproved model fallback while preserving the existing default model behavior", () => {
    assert.deepEqual(structuredJsonModelCandidates("approved-model", false), ["approved-model"]);
    assert.equal(structuredJsonModelCandidates("approved-model", true).length, 2);
    assert.deepEqual(structuredJsonModelCandidates("openai/gpt-oss-20b", true), ["openai/gpt-oss-20b"]);
  });
  it("invalidates a preview after changes in case revision, payer or ledger observation", () => {
    const before: ReviewSnapshot = { organizationId: "org-a", revision: 0, clientId: "payer-a", currency: "INR", today: "2026-12-05", state: newCollectionCase("invoice-a"), observation: { invoiceId: "invoice-a", dueDate: "2026-11-01", payableNow: 1000, cashReceived: 0, settled: false, cancelled: false, pendingClaim: false, remindersPaused: false } };
    assert.equal(samePreviewSnapshot(before, structuredClone(before)), true);
    for (const patch of [{ revision: 1 }, { clientId: "payer-b" }, { observation: { ...before.observation, pendingClaim: true } }, { observation: { ...before.observation, payableNow: 0, settled: true } }]) assert.equal(samePreviewSnapshot(before, { ...before, ...patch }), false);
  });
});
