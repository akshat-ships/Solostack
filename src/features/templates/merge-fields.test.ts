import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyMergeFieldsForReader, resolveMergeContext } from "./merge-fields";

describe("merge fields for client-facing text", () => {
  it("fills known tokens and never leaves raw {{tokens}}", () => {
    const ctx = resolveMergeContext({ client: { fullName: "Kite Labs" }, project: null });
    const out = applyMergeFieldsForReader(
      { scope: "{{client_name}} needs help with {{project_name}}. {{unknown_thing}}" },
      ctx,
    );
    assert.equal(out.scope, "Kite Labs needs help with this project. ");
  });
  it("walks arrays of items", () => {
    const out = applyMergeFieldsForReader([{ description: "Retainer for {{client_company}}" }], resolveMergeContext({}));
    assert.equal(out[0].description, "Retainer for your company");
  });
});
