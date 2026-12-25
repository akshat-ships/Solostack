import { parseGroqJson } from "@/features/ai-workflows/groq";

/** Requests one model may have open at once. The free limit is counted for each model. */
const AT_ONCE = 5;
/**
 * Made-up cases only. NVIDIA's free trial is for testing, so nothing from a real client may be
 * sent here. Waits its turn, and waits longer after being refused. Several models joined with a
 * plus share the work, because each one has its own limit.
 */
export function freeAi(names: string, stopAt = Date.now() + 25 * 60_000) {
  const key = process.env.NVIDIA_TEST_KEY;
  if (!key) throw new Error("Add NVIDIA_TEST_KEY to .env.test.local first.");
  const count = { calls: 0, refused: 0, failed: 0, waiting: 0 };
  // A line a minute, so a slow run never looks stuck.
  setInterval(() => console.error(names, JSON.stringify(count)), 60_000).unref();
  let open = 0;
  // "gap" is the time between requests to one model. It grows when refused, shrinks when accepted.
  const lanes = names.split("+").map((model) => ({ model, gap: 1500, nextAt: 0 }));
  const queue: (() => void)[] = [];
  const turn = async () => {
    if (open >= AT_ONCE * lanes.length) {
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
    const lane = lanes.reduce((a, b) => (b.nextAt < a.nextAt ? b : a));
    const { model } = lane;
    const at = Math.max(Date.now(), lane.nextAt);
    lane.nextAt = at + lane.gap;
    await new Promise((r) => setTimeout(r, Math.max(0, at - Date.now())));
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
        // Straight answers, as in the live app. Long reasoning takes a minute a call here.
        ...(model.startsWith("nvidia/") ? { chat_template_kwargs: { enable_thinking: false } } : {}),
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (res.status === 429 || res.status === 502 || res.status === 503) {
      count.refused++;
      lane.gap = Math.min(lane.gap * 1.4, 12_000);
      lane.nextAt = Math.max(lane.nextAt, Date.now() + lane.gap);
      return null;
    }
    if (!res.ok) throw new Error(String(res.status));
    count.calls++;
    lane.gap = Math.max(lane.gap * 0.85, 800);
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
