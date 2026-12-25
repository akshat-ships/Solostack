import "server-only";
import { parseGroqJson, parseRetryAfterMs } from "@/features/ai-workflows/groq";
import { log } from "@/lib/logger";

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

const ENDPOINT = "https://api.isoquant.ai/v1/chat/completions";
const MODEL = "deepseek-v4.1-flash";
const TIMEOUT_MS = 25_000;

export const isoquantReady = () => Boolean(process.env.ISOQUANT_API_KEY?.trim());

/**
 * One JSON answer from DeepSeek, through Isoquant. Every request asks for zero data
 * retention. Returns null on any failure, and logs never include the content.
 */
export async function askIsoquant(
  system: string,
  content: Part[],
  timeout = TIMEOUT_MS,
): Promise<unknown | null> {
  const key = process.env.ISOQUANT_API_KEY?.trim();
  if (!key) return null;
  const deadline = Date.now() + timeout;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "Isoquant-ZDR": "required",
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: system },
            { role: "user", content },
          ],
          temperature: 0,
          max_tokens: 4000,
          reasoning_effort: "low",
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(Math.max(deadline - Date.now(), 1)),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: { finish_reason?: string; message?: { content?: string | null } }[];
        };
        const choice = data.choices?.[0];
        if (!choice?.message?.content || choice.finish_reason === "length") {
          log.warn("isoquant.incomplete", { finish: choice?.finish_reason ?? null });
          return null;
        }
        return parseGroqJson(choice.message.content);
      }
      log.warn("isoquant.failed", { status: res.status, attempt });
      const wait = parseRetryAfterMs(res.headers.get("retry-after")) ?? 400;
      if (attempt === 2 || (res.status !== 429 && res.status < 500) || wait > 2000) return null;
      await new Promise((r) => setTimeout(r, wait));
    } catch (error) {
      log.warn("isoquant.unreachable", { reason: error instanceof Error ? error.name : "unknown" });
      return null;
    }
  }
  return null;
}
