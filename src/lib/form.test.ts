import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { fieldErrorsOf } from "./form";

describe("fieldErrorsOf", () => {
  it("returns a plain object React can send from a server action", () => {
    // Zod 4's flatten().fieldErrors has a null prototype; returning it from a
    // server action crashed the page ("Setup hit a snag") instead of showing
    // the field message.
    const r = z.object({ name: z.string().min(1, "Required") }).safeParse({ name: "" });
    assert.ok(!r.success);
    assert.equal(Object.getPrototypeOf(r.error.flatten().fieldErrors), null);
    const out = fieldErrorsOf(r.error);
    assert.equal(Object.getPrototypeOf(out), Object.prototype);
    assert.deepEqual(out, { name: ["Required"] });
  });
});
