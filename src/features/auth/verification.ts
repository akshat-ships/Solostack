import { productChoice } from "../products/destination";
import { forgotPasswordSchema } from "./schemas";

// Only public catalogue choices belong in verification emails and retry URLs.
export function withProduct(path: string, target: unknown) {
  const product = productChoice(target);
  if (!product) return path;
  return path + (path.includes("?") ? "&" : "?") + "next=" + encodeURIComponent(product.href);
}

type ResendDeps = {
  check: (email: string) => Promise<string | undefined>;
  send: (email: string) => Promise<{ error: { status?: number } | null }>;
};

export async function requestVerification(email: unknown, deps: ResendDeps) {
  const parsed = forgotPasswordSchema.safeParse({ email });
  if (!parsed.success) return { ok: false as const, error: "Check the email address and try again." };
  const unavailable = "We couldn’t request a new link. Please try again in a few minutes.";
  try {
    const blocked = await deps.check(parsed.data.email);
    if (blocked) return { ok: false as const, error: blocked };
    const { error } = await deps.send(parsed.data.email);
    if (error)
      return {
        ok: false as const,
        error:
          error.status === 429 ? "Please wait a minute before requesting another link." : unavailable,
      };
    return {
      ok: true as const,
      message: "Request accepted. Check your inbox for a new verification link.",
    };
  } catch {
    return { ok: false as const, error: unavailable };
  }
}
