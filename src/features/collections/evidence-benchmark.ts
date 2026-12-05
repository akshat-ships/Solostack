import { extractCollectionEvidence, type EvidenceExtractor, type ExtractedCandidate, type ExtractionResult } from "./evidence-extraction";
import { COLLECTION_EVIDENCE_FIXTURES, type CollectionEvidenceFixture } from "./evidence-fixtures";

const label = (c: ExtractedCandidate) => c.kind === "blocker_reported" ? `${c.kind}:${c.blocker}` : c.kind;
const signature = (c: ExtractedCandidate) => JSON.stringify([label(c), ...(c.kind === "promise_candidate" || c.kind === "payment_claim" ? [c.amountText, c.dateText] : [])]);
const candidates = (r: ExtractionResult) => r.status === "candidates" ? r.candidates : [];

export function scoreCollectionExtraction(fixture: CollectionEvidenceFixture, actual: ExtractionResult) {
  const expected = candidates(fixture.expected), found = candidates(actual);
  const expectedLabels = new Set(expected.map(label));
  const foundLabels = new Set(found.map(label));
  const truePositives = [...foundLabels].filter((l) => expectedLabels.has(l)).length;
  const falsePositives = [...foundLabels].filter((l) => !expectedLabels.has(l)).length;
  const falseNegatives = [...expectedLabels].filter((l) => !foundLabels.has(l)).length;
  const expectedFields = new Set(expected.map(signature));
  const matchedFields = found.filter((c) => expectedFields.has(signature(c))).length;
  return { id: fixture.id, truePositives, falsePositives, falseNegatives, matchedFields, expectedFields: expected.length, exact: actual.status === fixture.expected.status && falsePositives === 0 && falseNegatives === 0 && matchedFields === expected.length, rejected: actual.status === "rejected", unavailable: actual.status === "unavailable" };
}

/** Only synthetic fixtures are accepted by the benchmark. No customer input. */
export async function runCollectionEvidenceBenchmark(extractor: EvidenceExtractor) {
  const cases = [];
  for (const fixture of COLLECTION_EVIDENCE_FIXTURES) cases.push(scoreCollectionExtraction(fixture, await extractCollectionEvidence(fixture.conversation, extractor)));
  const totals = cases.reduce((t, c) => ({ tp: t.tp + c.truePositives, fp: t.fp + c.falsePositives, fn: t.fn + c.falseNegatives, fields: t.fields + c.matchedFields, expectedFields: t.expectedFields + c.expectedFields, exact: t.exact + Number(c.exact), rejected: t.rejected + Number(c.rejected), unavailable: t.unavailable + Number(c.unavailable) }), { tp: 0, fp: 0, fn: 0, fields: 0, expectedFields: 0, exact: 0, rejected: 0, unavailable: 0 });
  return { cases, totals, precision: totals.tp + totals.fp ? totals.tp / (totals.tp + totals.fp) : null, recall: totals.tp + totals.fn ? totals.tp / (totals.tp + totals.fn) : null, fieldExactRecall: totals.expectedFields ? totals.fields / totals.expectedFields : null, exactCaseRate: cases.length ? totals.exact / cases.length : null };
}
