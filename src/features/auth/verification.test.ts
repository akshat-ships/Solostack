import { test } from "node:test";
import assert from "node:assert/strict";
import { requestVerification, withProduct } from "./verification";
import { bundles } from "../products/catalog";
import { setHref } from "../products/destination";

test("verification and retry preserve a product bundle once, excluding unknown destinations", () => {
  const target = setHref(bundles[1]);
  for (const path of [
    "/auth/callback",
    "/login?error=missing_code",
    "/signup?error=oauth_unavailable",
  ]) {
    const url = new URL(withProduct(path, target), "https://example.invalid");
    assert.deepEqual(url.searchParams.getAll("next"), [target]);
    assert.equal(url.searchParams.has("error"), path.includes("?"));
    for (const unknown of [null, "//external.invalid", "/admin", "/dashboard/products?set=unknown"])
      assert.equal(withProduct(path, unknown), path);
  }
});

test("resend checks email and gates before calling the provider", async () => {
  const sent: string[] = [];
  const send = async (email: string) => {
    sent.push(email);
    return { error: null };
  };
  const check = async () => undefined;
  assert.equal((await requestVerification("bad", { check, send })).ok, false);
  assert.equal(
    (await requestVerification("test@example.invalid", { check: async () => "Try later", send })).ok,
    false,
  );
  assert.deepEqual(sent, []);
  assert.equal((await requestVerification(" test@example.invalid ", { check, send })).ok, true);
  assert.deepEqual(sent, ["test@example.invalid"]);
});

test("resend does not show success on provider or connection failure", async () => {
  for (const send of [
    async () => ({ error: { status: 429 } }),
    async () => ({ error: { status: 503 } }),
    async () => {
      throw new Error("offline");
    },
  ]) {
    const result = await requestVerification("test@example.invalid", {
      check: async () => undefined,
      send,
    });
    assert.equal(result.ok, false);
    assert.ok(result.error);
  }
});
