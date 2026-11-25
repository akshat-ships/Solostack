import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ATTRIBUTION_END, ATTRIBUTION_START, planAllowsWhiteLabel, stripEmailAttribution } from "./plan";

const sub = (plan: "free" | "pro" | "business", status = "active", trialEndsAt: string | null = null) =>
  ({ userId: "u", plan, status, trialEndsAt, currentPeriodEnd: null, razorpaySubscriptionId: null }) as never;

describe("white-label entitlement", () => {
  it("is Business only, whatever early access says", () => {
    assert.equal(planAllowsWhiteLabel(null), false);
    assert.equal(planAllowsWhiteLabel(sub("free")), false);
    assert.equal(planAllowsWhiteLabel(sub("pro")), false);
    assert.equal(planAllowsWhiteLabel(sub("business")), true);
  });
  it("ends when Business lapses or a trial runs out", () => {
    assert.equal(planAllowsWhiteLabel(sub("business", "canceled")), false);
    assert.equal(planAllowsWhiteLabel(sub("business", "trialing", "2000-01-01T00:00:00Z")), false);
    assert.equal(planAllowsWhiteLabel(sub("business", "trialing", "2999-01-01T00:00:00Z")), true);
  });
});

describe("email attribution", () => {
  it("strips the Powered-by part and the default sign-off", () => {
    const html = `<p>Sent by Acme.${ATTRIBUTION_START} Powered by <a>Stackivo</a>.${ATTRIBUTION_END}</p>`;
    const out = stripEmailAttribution(html, "Hello\n\n— Stackivo");
    assert.equal(out.html, "<p>Sent by Acme.</p>");
    assert.equal(out.text, "Hello");
    assert.equal(stripEmailAttribution("x", "Hi\n\n— Asha").text, "Hi\n\n— Asha");
  });
});
