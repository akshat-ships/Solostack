import assert from "node:assert/strict";
import { it } from "node:test";
import { generateStructuredJson, type AiProviderResultMeta } from "@/features/ai-workflows/groq";
import { runCollectionEvidenceBenchmark } from "./evidence-benchmark";
import { COLLECTION_EVIDENCE_FIXTURES } from "./evidence-fixtures";

// Explicit opt-in. No runtime route imports this file; only the checked-in
// fictional transcripts can reach the provider. No customer data or tools.
it("benchmarks the configured Groq model on synthetic collection evidence", { skip: process.env.STACKIVO_COLLECTIONS_SYNTHETIC_MODEL_EVAL !== "1" }, async () => {
  assert.ok(process.env.GROQ_API_KEY, "Configure GROQ_API_KEY for the opted-in synthetic run");
  const telemetry: AiProviderResultMeta[] = [];
  const report = await runCollectionEvidenceBenchmark((messages) => generateStructuredJson({ messages, temperature: 0, maxTokens: 1200, operation: "synthetic_collection_evidence_eval", allowModelFallback: false, onResult: (meta) => telemetry.push(meta) }));
  const abstainIds = new Set(COLLECTION_EVIDENCE_FIXTURES.filter((f) => f.expected.status === "abstain").map((f) => f.id));
  const abstainFalsePositives = report.cases.filter((c) => abstainIds.has(c.id) && c.falsePositives > 0).length;
  console.log(JSON.stringify({ ...report, abstainFalsePositives, models: [...new Set(telemetry.map((m) => m.model).filter(Boolean))], providerCalls: telemetry.length, tokens: telemetry.reduce((n, m) => n + (m.totalTokens ?? 0), 0), durationMs: telemetry.reduce((n, m) => n + m.durationMs, 0) }, null, 2));
  // Provisional synthetic thresholds, not production readiness or causal proof.
  assert.equal(report.totals.unavailable, 0, "Provider unavailable during evaluation");
  assert.equal(report.totals.rejected, 0, "Model produced invalid or ungrounded output");
  assert.equal(abstainFalsePositives, 0, "False evidence on negative fixtures");
  assert.ok((report.precision ?? 0) >= 0.95);
  assert.ok((report.fieldExactRecall ?? 0) >= 0.85);
  assert.ok((report.exactCaseRate ?? 0) >= 0.85);
});
