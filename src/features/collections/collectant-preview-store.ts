import { z } from "zod";
import { collectantSourceKey, replayCollectantJournal, type CaseJournal } from "./collectant-journal";
import { nextCollectantTask, type CollectantCase } from "./collectant-workflow";
import { COLLECTANT_HISTORY_LIMIT } from "./collectant-command-schema";

export const sampleScope = { organizationId: "sample-workspace", actorId: "sample-operator", role: "owner" };
export type PreviewData = { today: string; journals: Record<string, CaseJournal> };
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
});
const checkpoint = z.object({
  version: z.literal(1), scope: z.string().min(1), token: z.string().uuid(), today: day,
  cases: z.array(z.object({
    id: z.string().regex(/^(?:demo-[123]|[a-f0-9-]{36})$/),
    head: z.number().int().positive().max(COLLECTANT_HISTORY_LIMIT),
    events: z.array(z.unknown()).min(1).max(COLLECTANT_HISTORY_LIMIT),
  }).strict()).min(1).max(100),
}).strict();

export function previewCheckpoint(scope: string, data: PreviewData) {
  return checkpoint.parse({
    version: 1, scope, token: crypto.randomUUID(), today: data.today,
    cases: Object.entries(data.journals).map(([id, events]) => ({ id, head: events.at(-1)?.revision, events })),
  });
}

export function restorePreview(raw: unknown, scope: string, initialDay: string) {
  const saved = checkpoint.parse(raw);
  if (saved.scope !== scope) throw new Error("Wrong preview scope.");
  const journals: PreviewData["journals"] = {};
  const sources = new Set<string>();
  for (const { id, head, events } of saved.cases) {
    if (head !== events.length || journals[id]) throw new Error("Invalid case history.");
    const replay = replayCollectantJournal(events, sampleScope.organizationId, id);
    const source = collectantSourceKey(replay.state);
    if (sources.has(source) || replay.events.some(e => e.actorId !== sampleScope.actorId || e.on > saved.today)) {
      throw new Error("Invalid sample history.");
    }
    sources.add(source);
    journals[id] = replay.events;
  }
  const today = day.parse(initialDay) > saved.today ? initialDay : saved.today;
  return { token: saved.token, data: { journals, today } };
}

/** Only the latest revision can schedule a review. Nothing is enqueued or sent. */
export function reviewQueue(cases: CollectantCase[], today: string) {
  return cases.flatMap(c => {
    const updated = c.audit.at(-1)!.on;
    const task = nextCollectantTask(c, today);
    if (task.kind === "closed" || !task.reviewOn) return [];
    const prior = nextCollectantTask(c, updated);
    const due = task.kind === "wait" ? task.reviewOn : prior.reviewOn ?? task.reviewOn;
    return [{ id: c.id, revision: c.revision, due, ready: task.kind !== "wait", task }];
  }).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
}

// Fictional preview data only. One transaction checks the previous token and
// replaces the whole snapshot so parallel tabs cannot silently lose a revision.
export async function previewStorage(scope: string, change?: {
  expected: string | null; next: ReturnType<typeof previewCheckpoint> | null;
}) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("stackivo-collectant-preview", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("samples");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction("samples", change ? "readwrite" : "readonly");
      const store = tx.objectStore("samples");
      const request = store.get(scope);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? new Error("Preview changed in another tab."));
      request.onsuccess = () => {
        if (!change) return;
        const token = request.result === undefined ? null : request.result?.token;
        if (token !== change.expected || (change.next && change.next.scope !== scope)) {
          tx.abort();
          return;
        }
        if (change.next) store.put(change.next, scope);
        else store.delete(scope);
      };
    });
  } finally {
    db.close();
  }
}
