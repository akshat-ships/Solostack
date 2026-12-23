// Only use rows supplied by the request-scoped client query. Never infer
// a match from display names, ordering or a previously selected contact.
export async function invoiceClients<T extends { id: string }>(
  clients: T[],
  id: string | null,
  lookup: (id: string) => Promise<T | null>,
) {
  if (!id) return { clients, selected: "" };
  const match = clients.find((c) => c.id === id);
  if (match) return { clients, selected: match.id };
  const existing = await lookup(id);
  if (!existing || existing.id !== id) return null;
  return { clients: [existing, ...clients], selected: existing.id };
}
