import assert from "node:assert/strict";
import { test } from "node:test";
import { createVirtualAccount } from "./razorpay/client";
import { createPlatformInvoiceOrder } from "./razorpay/platform-orders";

test("no payment can start that would land client money with Stackivo", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  const order = { amountPaise: 4500000, currency: "INR", receipt: "inv_1", notes: {} };
  await assert.rejects(createPlatformInvoiceOrder(order), /isn’t available/);
  const account = { name: "A", description: "B", amountPaise: 100, closeByUnix: 1, receipt: "1" };
  await assert.rejects(createVirtualAccount(account), /isn’t available/);
  assert.equal(calls.mock.callCount(), 0);
});
