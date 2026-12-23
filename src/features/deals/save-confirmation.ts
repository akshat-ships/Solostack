import { replay, type RecordSet } from "./model";

export type ReadBack = (day: string) => Promise<RecordSet[] | null>;

// The server may have committed just before the response was lost. Do not retry
// a mutation. A fresh, independently authorised read can confirm the exact result.
export async function saveOnce(
  send: () => Promise<boolean>,
  readBack: ReadBack | undefined,
  expected: RecordSet[],
  today: string,
) {
  try {
    if (await send()) return true;
  } catch {
    // A transport error alone tells us nothing about the commit.
  }
  if (!readBack || !expected.length) return false;
  try {
    const actual = await readBack(today);
    if (!actual || actual.length !== expected.length) return false;
    const byId = new Map(actual.map((row) => [row.id, row]));
    // Compare validated events, never the derived total. Two different payments
    // can have the same amount, and PostgreSQL JSONB may reorder object keys.
    for (const row of expected) {
      const saved = byId.get(row.id);
      if (
        !saved ||
        row.entries.length !== saved.entries.length ||
        JSON.stringify(replay(row).entries) !== JSON.stringify(replay(saved).entries)
      )
        return false;
      byId.delete(row.id);
    }
    return byId.size === 0;
  } catch {
    return false;
  }
}
