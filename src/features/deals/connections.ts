import { payerKey, type Deal, type RecordSet } from "./model";

export type LinkedClient = { id: string; name: string; paused: boolean; needsReview: boolean };

export function referencedClients(records: RecordSet[]) {
  return records.flatMap((record) => {
    const start = record.entries[0]?.change;
    return start?.type === "start" && start.clientId ? [start.clientId] : [];
  });
}
export function connectionHold(d: Pick<Deal, "payer" | "clientId">, clients: LinkedClient[]) {
  if (!d.clientId) return null;
  const client = clients.find((c) => c.id === d.clientId);
  if (!client) return "The linked client is unavailable. Confirm workspace access before reaching out.";
  if (client.paused) return "Reminders are paused on the linked client. Keep outreach on hold.";
  if (client.needsReview) return "Check the linked client’s details before considering contact.";
  if (payerKey(client.name) !== payerKey(d.payer))
    return "The client name has changed. Check the original payer before reaching out.";
  return null;
}
