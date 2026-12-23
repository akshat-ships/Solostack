import assert from "node:assert/strict";
import test from "node:test";
import { clientThemeVars, readableBrand } from "./client-theme";

test("a dark brand colour is kept as chosen", () => {
  const b = readableBrand("8A2F4F");
  assert.equal(b.h, 339);
  assert.equal(b.light, 36);
});

test("a pale brand colour is darkened until white text reads on it", () => {
  const b = readableBrand("FFE600");
  assert.ok(b.light < 35, `still too light: ${b.light}`);
});

test("a very dark brand is lightened for dark surfaces", () => {
  const b = readableBrand("111936");
  assert.ok(b.dark >= 50);
});

test("grey brands stay neutral and bad values fall back", () => {
  assert.equal((clientThemeVars("777777") as Record<string, string>)["--client-k"], "0");
  assert.deepEqual(readableBrand("nope"), readableBrand(null));
});
