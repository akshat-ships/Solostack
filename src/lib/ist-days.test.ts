import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { istDate, istDaysSince } from "./ist-days";

describe("IST day counts", () => {
  it("rolls over at IST midnight, not UTC midnight", () => {
    // 01:18 IST on 26 Nov = 19:48 UTC on 25 Nov. UTC maths said 164 here
    // while the money brief said 165 — the dashboard showed both.
    const now = new Date("2026-11-25T19:48:00Z");
    assert.equal(istDate(now), "2026-11-26");
    assert.equal(istDaysSince("2026-06-14", now), 165);
  });

  it("is negative for future dates and zero on the day", () => {
    const now = new Date("2026-11-26T06:00:00Z");
    assert.equal(istDaysSince("2026-11-26", now), 0);
    assert.equal(istDaysSince("2026-11-29", now), -3);
  });
});
