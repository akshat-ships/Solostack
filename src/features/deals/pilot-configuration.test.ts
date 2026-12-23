import { test } from "node:test";
import assert from "node:assert/strict";
import { pilotConfiguration } from "./pilot-configuration";
import { org, other } from "./testing/fixture";

const workspace = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-fixture",
};
const full = {
  ...workspace,
  SUPABASE_SERVICE_ROLE_KEY: "private-fixture",
  GROQ_API_KEY: "provider-fixture",
  GROQ_MODEL: "sample",
  STACKIVO_COLLECTIONS_AI_APPROVED_MODEL: "sample",
  UPSTASH_REDIS_REST_URL: "https://redis.example.test",
  UPSTASH_REDIS_REST_TOKEN: "rate-fixture",
  STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS: org,
  STACKIVO_DEALS_AI_ORG_IDS: other + ", " + org,
};
test("pilot configuration distinguishes a signed-in workspace from optional model review", () => {
  assert.deepEqual(pilotConfiguration(workspace).workspace, []);
  assert.ok(pilotConfiguration(workspace).review.includes("GROQ_API_KEY"));
  assert.deepEqual(pilotConfiguration(full), { workspace: [], review: [] });
  for (const placeholder of ["YOUR_SUPABASE_ANON_KEY", "preview-only", "eval-placeholder-anon-key", " "])
    assert.ok(
      pilotConfiguration({ ...workspace, NEXT_PUBLIC_SUPABASE_ANON_KEY: placeholder }).workspace.length,
    );
  assert.ok(
    pilotConfiguration({
      ...workspace,
      NEXT_PUBLIC_SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
    }).workspace.length,
  );
});
test("the offline check reports misconfiguration without displaying values", () => {
  const result = pilotConfiguration({
    ...full,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: full.SUPABASE_SERVICE_ROLE_KEY,
    STACKIVO_DEALS_AI_ORG_IDS: other,
    GROQ_MODEL: "wrong-model",
  });
  assert.equal(result.workspace.length, 1);
  assert.equal(result.review.length, 2);
  for (const privateValue of [
    org,
    other,
    full.SUPABASE_SERVICE_ROLE_KEY,
    full.GROQ_API_KEY,
    full.UPSTASH_REDIS_REST_TOKEN,
    "wrong-model",
  ])
    assert.ok(!JSON.stringify(result).includes(privateValue));
});
