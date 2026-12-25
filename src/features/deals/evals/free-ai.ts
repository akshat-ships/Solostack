import { parseGroqJson } from "@/features/ai-workflows/groq";

/** The free limit is for the whole key, so every model waits in one line. */
const AT_ONCE = 2;
let open = 0;
let quietUntil = 0;
const queue: (() => void)[] = [];
/**
 * Made-up cases only. NVIDIA's free trial is for testing, so nothing from a real client may be
 * sent here. Waits its turn, and waits longer after being refused.
 */
export function freeAi(model: string, stopAt = Date.now() + 25 * 60_000) {
  const key = process.env.NVIDIA_TEST_KEY;
  if (!key) throw new Error("Add NVIDIA_TEST_KEY to .env.test.local first.");
  const count = { calls: 0, refused: 0, failed: 0, waiting: 0 };
  // A line a minute, so a slow run never looks stuck.
  setInterval(() => console.error(model, JSON.stringify(count)), 60_000).unref();
  const turn = async () => {
    if (open >= AT_ONCE) {
      count.waiting++;
      await new Promise<void>((go) => queue.push(go));
      count.waiting--;
    }
    open++;
  };
  const done = () => {
    open--;
    queue.shift()?.();
  };
  const once = async (system: string, user: string) => {
    const pause = quietUntil - Date.now();
    if (pause > 0) await new Promise((r) => setTimeout(r, pause));
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        max_tokens: 6000,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (res.status === 429 || res.status === 502 || res.status === 503) {
      count.refused++;
      quietUntil = Date.now() + 2000 + Math.random() * 1000;
      return null;
    }
    if (!res.ok) throw new Error(String(res.status));
    count.calls++;
    const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
    return parseGroqJson(data.choices?.[0]?.message?.content ?? "");
  };
  const ask = async (system: string, user: string): Promise<unknown | null> => {
    await turn();
    try {
      for (let attempt = 0; attempt < 60 && Date.now() < stopAt; attempt++) {
        try {
          const read = await once(system, user);
          if (read) return read;
        } catch {
          if (++count.failed > 40) return null;
        }
      }
      return null;
    } finally {
      done();
    }
  };
  return { ask, count };
}
