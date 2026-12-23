import { test } from "node:test";
import assert from "node:assert/strict";
import { invoiceClients } from "./client-handoff";

test("the chosen client survives the list limit without duplicating records", async () => {
  const clients = [
    { id: "1", name: "Studio" },
    { id: "2", name: "Studio" },
  ];
  const unused = async () => {
    throw new Error("unnecessary read");
  };
  assert.equal((await invoiceClients(clients, null, unused))?.selected, "");
  assert.deepEqual(await invoiceClients(clients, "2", unused), { clients, selected: "2" });
  const old = { id: "3", name: "Studio" };
  assert.deepEqual(await invoiceClients(clients, "3", async () => old), {
    clients: [old, ...clients],
    selected: "3",
  });
  assert.equal(clients.length, 2);
});

test("an inaccessible or mismatched client never selects a fallback payer", async () => {
  const clients = [{ id: "other" }];
  assert.equal(await invoiceClients(clients, "missing", async () => null), null);
  assert.equal(await invoiceClients(clients, "missing", async () => clients[0]), null);
});
