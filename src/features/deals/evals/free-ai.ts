import { parseGroqJson } from "@/features/ai-workflows/groq";

/**
 * Made-up cases only. NVIDIA's free trial is for testing, so nothing from a real client may be
 * sent here. Keeps to its limit, and slows down when it is refused.
 */
export function freeAi(model: string, stopAt = Date.now() + 9 * 60_000) {
  const key = process.env.NVIDIA_TEST_KEY;
  if (!key) throw new Error("Add NVIDIA_TEST_KEY to .env.test.local first.");
  let next = 0;
  let gap = 2500;
  const count = { calls: 0, refused: 0, failed: 0 };
  const ask = async (system: string, user: string): Promise<unknown | null> => {
    for (let attempt = 0; attempt < 30 && Date.now() < stopAt; attempt++) {
      const at = Math.max(Date.now(), next);
      next = at + gap;
      await new Promise((r) => setTimeout(r, at - Date.now()));
      try {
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
          signal: AbortSignal.timeout(90_000),
        });
        if (res.status === 429) {
          count.refused++;
          gap = Math.min(15_000, gap * 1.3);
          continue;
        }
        if (!res.ok) throw new Error(String(res.status));
        gap = Math.max(1600, gap * 0.95);
        count.calls++;
        const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
        const read = parseGroqJson(data.choices?.[0]?.message?.content ?? "");
        if (read) return read;
      } catch {
        if (++count.failed > 20) return null;
      }
    }
    return null;
  };
  return { ask, count };
}
