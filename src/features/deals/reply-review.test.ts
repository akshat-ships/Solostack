import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { indiaDay, org, other, prepareDatabase, user, deal } from "./testing/fixture";
import { testClient } from "./testing/transport";
import { readWorkspace, writeDeal } from "./repository";
import { replay, type Entry } from "./model";
import { progress } from "./recovery";
import { approvedReviewRole, reviewPrivateReply } from "./reply-review";
import { mergedHints, type ReviewRequest } from "./reply";
import { replyPrivacy } from "../collections/reply-privacy";
import { validatePreviewReply } from "../collections/evidence-preview-policy";

test("labelled references, phone numbers, payment handles and links can be hidden locally", () => {
  for (const secret of [
    "UTR: AXIS892023ABC",
    "UTR 1234 5678 9012",
    "Txn ID: PAY-71455",
    "UPI Ref #TXN9831",
    "ABCD0123ABC",
    "ABCDE1234F",
    "finance@agency.test",
    "name@upi",
    "+91 99887 65544",
    "९९८८७६५५४४",
    "https://example.test/pay",
    "upi://pay?pa=test@upi",
  ]) {
    const excerpt = "We already paid. " + secret + ". Stop contacting us.";
    const check = replyPrivacy(excerpt);
    assert.equal(check.sensitive, true, secret);
    assert.equal(validatePreviewReply(excerpt, true).ok, false, secret);
    assert.ok(check.suggestion);
    assert.ok(check.suggestion.includes("[removed]"));
    assert.ok(!check.suggestion.includes(secret));
    assert.ok(!/5678|9012/.test(check.suggestion));
    assert.ok(validatePreviewReply(check.suggestion, true).ok, secret);
    assert.deepEqual(
      mergedHints(check.suggestion, []).map((h) => h.action),
      ["object", "claim"],
    );
  }
  for (const text of [
    "We accept ₹25,000 but dispute ₹5,000.",
    "Please resend the invoice.",
    "Paid on 21 Dec 2026.",
  ]) {
    assert.deepEqual(replyPrivacy(text), { sensitive: false, suggestion: null });
  }
});

test("a mask never authorises sharing or bypasses other sensitive labels", () => {
  const text = "We already paid. finance@example.test OTP 123456";
  const cleaned = replyPrivacy(text).suggestion!;
  assert.equal(validatePreviewReply(cleaned, true).ok, false);
  assert.equal(validatePreviewReply("We already paid.", false).ok, false);
  for (const text of [
    "Password: secret",
    "Card no 1234",
    "A/c number 1234",
    "UPI PIN 2222",
    "pa\u200Bssword secret",
    "OTP below",
    "पासवर्ड 1234",
  ]) {
    assert.equal(validatePreviewReply(text, true).ok, false, text);
  }
});

// Exercise the real request builder, provider adapter and response parser.
// Only the two network boundaries are fixtures. The auth session, date and
// limiter are explicitly controlled so each race can be reproduced.
test("Deals review with a simulated session and intercepted provider HTTP", async (t) => {
  const db = new PGlite();
  const env = {
    SUPABASE_SERVICE_ROLE_KEY: "test-only-placeholder",
    GROQ_MODEL: "approved-test-model",
    GROQ_API_KEY: "test-only-no-key",
    STACKIVO_COLLECTIONS_AI_APPROVED_MODEL: "approved-test-model",
    STACKIVO_DEALS_AI_ORG_IDS: org,
    STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS: org,
    UPSTASH_REDIS_REST_URL: "https://rate.invalid",
    UPSTASH_REDIS_REST_TOKEN: "test-only-no-token",
  };
  const old = new Map(Object.keys(env).map((k) => [k, process.env[k]]));
  const scope = { actor_id: user, organization_id: org };
  const excerpt = "We already paid.";
  const candidate = {
    kind: "payment_claim",
    sourceId: "reply",
    quote: excerpt,
    amountText: null,
    dateText: null,
  };
  const success = { status: "candidates", candidates: [candidate] };
  const calls: Request[] = [];
  let respond = async () =>
    Response.json({ choices: [{ message: { content: JSON.stringify(success) } }] });
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(new Request(input, init));
    return respond();
  });
  try {
    Object.assign(process.env, env);
    await prepareDatabase(db);
    const day = await indiaDay(db);
    const { client, errors } = testClient(db, scope);
    const noLinks = async () => [];
    const save = (revision: number, change: Entry["change"]) =>
      writeDeal(client, scope, deal, revision, { on: day, change }, day, noLinks);
    const load = async () => replay((await readWorkspace(client, scope, day)).records[0]);
    assert.ok(
      await save(0, {
        type: "start",
        name: "Confidential project",
        payer: "Private brand",
        offer: { fee: 3500000, scope: "Private deliverables", terms: "", usage: "" },
        source: "Private chat",
        opening: { due: "2020-01-01", blocker: "unknown", response: "refusal" },
      }),
    );
    const opened = await load();
    const request: ReviewRequest = {
      id: deal,
      entries: 1,
      revision: opened.recovery!.revision,
      day,
      excerpt,
      consent: true,
    };
    const services = {
      identity: async () => scope,
      role: async () => "member",
      database: async () => client,
      today: () => day,
      limit: async () => true,
    };
    const run = (
      patch: Partial<ReviewRequest> = {},
      overrides: Partial<Parameters<typeof reviewPrivateReply>[2]> = {},
    ) => reviewPrivateReply(scope, { ...request, ...patch }, { ...services, ...overrides });
    await t.test(
      "does not send on invalid input, missing approval, stale entries, wrong role or rate denial",
      async () => {
        for (const patch of [
          { consent: false },
          { excerpt: "UTR: ABCD2390" },
          { excerpt: "x".repeat(381) },
          { day: "2000-01-01" },
          { entries: 2 },
          { revision: 99 },
          { id: other },
        ]) {
          assert.equal((await run(patch)).ok, false);
        }
        for (const key of [
          "STACKIVO_DEALS_AI_ORG_IDS",
          "STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS",
          "STACKIVO_COLLECTIONS_AI_APPROVED_MODEL",
          "SUPABASE_SERVICE_ROLE_KEY",
          "GROQ_MODEL",
          "GROQ_API_KEY",
          "UPSTASH_REDIS_REST_TOKEN",
        ] as const) {
          process.env[key] = " ";
          assert.equal(approvedReviewRole(scope, "member"), null);
          assert.equal((await run()).ok, false);
          process.env[key] = env[key];
        }
        assert.equal(
          (await run({}, { identity: async () => ({ ...scope, actor_id: other }) })).ok,
          false,
        );
        assert.equal((await run({}, { role: async () => "viewer" })).ok, false);
        assert.equal((await run({}, { limit: async () => false })).ok, false);
        assert.equal(calls.length, 0);
      },
    );
    await t.test("only the approved excerpt is sent and no money or history changes", async () => {
      assert.deepEqual(await run(), { ok: true, candidates: [candidate] });
      assert.equal(calls.length, 1);
      const sent = calls[0];
      assert.equal(sent.method, "POST");
      assert.equal(sent.url, "https://api.groq.com/openai/v1/chat/completions");
      const payload = await sent.json();
      assert.equal(payload.model, env.GROQ_MODEL);
      assert.equal(payload.messages.length, 2);
      assert.deepEqual(JSON.parse(payload.messages[1].content), {
        messages: [{ id: "reply", speaker: "payer", text: excerpt }],
      });
      assert.ok(!("tools" in payload));
      for (const token of [
        deal,
        org,
        user,
        "Confidential project",
        "Private brand",
        "Private chat",
        "Private deliverables",
        "3500000",
        "test-only-no-key",
      ])
        assert.ok(!JSON.stringify(payload).includes(token));
      const after = await load();
      assert.deepEqual(after.entries, opened.entries);
      assert.equal(progress(after)?.received, 0);
    });
    await t.test(
      "a model rejection never falls back to another model, and invented quotes stay out",
      async () => {
        respond = async () => Response.json({ error: { code: "model_not_found" } }, { status: 404 });
        assert.equal((await run()).ok, false);
        assert.equal(calls.length, 2);
        respond = async () =>
          Response.json({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    ...success,
                    candidates: [{ ...candidate, quote: "Paid yesterday." }],
                  }),
                },
              },
            ],
          });
        assert.equal((await run()).ok, false);
        assert.equal(calls.length, 3);
      },
    );
    await t.test("a real quote about brand funding cannot become a creator transfer", async () => {
      const quote = "The brand paid us.";
      respond = async () =>
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({ ...success, candidates: [{ ...candidate, quote }] }),
              },
            },
          ],
        });
      const result = await run({ excerpt: quote });
      assert.equal(result.ok, false);
      if (!result.ok) assert.match(result.message, /ambiguous/);
      assert.equal((await load()).recovery?.pendingClaim, null);
    });
    await t.test(
      "a private review scheduled while checking quota prevents any transmission",
      async () => {
        const before = calls.length;
        const result = await run(
          {},
          {
            limit: async () =>
              save(1, {
                type: "update",
                action: "reviewLater",
                date: "2099-01-01",
                source: "Private review",
              }),
          },
        );
        assert.equal(result.ok, false);
        assert.equal(calls.length, before);
        assert.equal((await load()).recovery!.revision, request.revision);
      },
    );
    await t.test(
      "a concurrent credit discards the provider result while retaining actual cash",
      async () => {
        const before = calls.length;
        respond = async () => {
          await save(2, { type: "update", action: "receipt", amount: 1000000, source: "Credit A" });
          return Response.json({ choices: [{ message: { content: JSON.stringify(success) } }] });
        };
        assert.equal((await run({ entries: 2 })).ok, false);
        assert.equal(calls.length, before + 1);
        const paid = await load();
        assert.equal(progress(paid)?.received, 1000000);
        assert.equal(progress(paid)?.open, 2500000);
      },
    );
    await t.test(
      "database membership revocation during review blocks the result even with a cached role",
      async () => {
        const row = await load();
        const before = calls.length;
        respond = async () => {
          await db.query(
            "update organization_members set revoked_at=now() where organization_id=$1 and user_id=$2",
            [org, user],
          );
          return Response.json({ choices: [{ message: { content: JSON.stringify(success) } }] });
        };
        assert.equal(
          (await run({ entries: row.entries.length, revision: row.recovery!.revision })).ok,
          false,
        );
        assert.equal(calls.length, before + 1);
        assert.equal((await readWorkspace(client, scope, day)).records.length, 0);
      },
    );
    assert.deepEqual(errors, []);
  } finally {
    for (const [key, value] of old) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await db.close();
  }
});
