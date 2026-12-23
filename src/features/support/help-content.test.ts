import assert from "node:assert/strict";
import { test } from "node:test";
import { findAnswer, helpTopics } from "./help-content";

test("every help answer has its own address", () => {
  const slugs = helpTopics.flatMap((t) => t.answers.map((a) => a.slug));
  assert.equal(new Set(slugs).size, slugs.length);
  for (const slug of slugs) assert.equal(findAnswer(slug)?.answer.slug, slug);
  assert.equal(findAnswer("nothing-here"), null);
});
