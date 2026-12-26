/**
 * Stackivo — Cloudflare Email Worker (inbound support email → ticket).
 *
 * Cloudflare Email Routing delivers messages addressed to support@stackivo.me
 * (and plus-addressed variants like support+<token>@stackivo.me) to this
 * worker. It parses the sender, subject, plain-text body, Message-ID, and the
 * plus-address token, then POSTs a small JSON payload to the Stackivo app.
 *
 * Idempotency is handled server-side via the RFC Message-ID, so Cloudflare
 * retries are safe.
 *
 * Required secrets/vars (set with `wrangler secret put` / in the dashboard):
 *   STACKIVO_INBOUND_URL     e.g. https://stackivo.me/api/support/inbound
 *   SUPPORT_INBOUND_SECRET   must match the app's SUPPORT_INBOUND_SECRET
 *   FORWARD_TO               (optional) human mailbox to also receive a copy,
 *                            e.g. founder@yourworkspace.com
 *
 * Deploy: see README.md in this folder.
 */

import { extractTextBody } from "./mime.mjs";

const worker = {
  /**
   * @param {ForwardableEmailMessage} message
   * @param {{ STACKIVO_INBOUND_URL: string, SUPPORT_INBOUND_SECRET: string, FORWARD_TO?: string }} env
   */
  async email(message, env) {
    try {
      const to = String(message.to || "");
      const from = String(message.from || "");
      const headers = message.headers;
      const subject = headers.get("subject") || "";
      const messageId = headers.get("message-id") || "";

      // Extract the plus-address token: support+<token>@domain
      let token = null;
      const plus = to.match(/\+([^@]+)@/);
      if (plus) token = plus[1];

      // Read the raw message and pull a plain-text body.
      const text = extractTextBody(await streamToBytes(message.raw));

      const fromName = parseFromName(headers.get("from") || from);

      // collectant+<token>@ is a client answering one Collectant case. The rest is support.
      const url = /^collectant\+/i.test(to)
        ? new URL("/api/collectant/inbound", env.STACKIVO_INBOUND_URL).href
        : env.STACKIVO_INBOUND_URL;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.SUPPORT_INBOUND_SECRET}`,
        },
        body: JSON.stringify({
          token,
          messageId,
          from,
          fromName,
          subject,
          text,
        }),
      });

      if (!res.ok) {
        // Non-2xx → let Cloudflare retry (server signalled a transient error).
        console.error("inbound POST failed", res.status, await safeText(res));
      }
    } catch (err) {
      console.error("worker error", err && err.message ? err.message : String(err));
    }

    // Optionally also forward a copy to a human mailbox (Google Workspace).
    if (env.FORWARD_TO) {
      try {
        await message.forward(env.FORWARD_TO);
      } catch (err) {
        console.error("forward failed", err && err.message ? err.message : String(err));
      }
    }
  },
};

export default worker;

async function streamToBytes(stream) {
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  // Cap at ~1MB to stay well within worker limits.
  const MAX = 1_000_000;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    if (total > MAX) break;
  }
  return concat(chunks, total);
}

function concat(chunks, total) {
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

function parseFromName(fromHeader) {
  const m = fromHeader.match(/^\s*"?([^"<]+?)"?\s*</);
  return m ? m[1].trim() : null;
}

async function safeText(res) {
  try {
    return await res.text();
  } catch {
    return "";
  }
}
