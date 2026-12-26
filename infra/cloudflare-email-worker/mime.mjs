/** Finds the words in a raw email. Kept apart from the worker so it can be tested. */

/** One character per byte, so nothing is lost before the right charset is known. */
export function binary(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192)
    out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}
const toBytes = (text) => Uint8Array.from(text, (c) => c.charCodeAt(0) & 255);

function inCharset(bytes, charset) {
  try {
    return new TextDecoder(charset || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function decoded(body, encoding, charset) {
  if (encoding === "quoted-printable")
    body = body
      .replace(/[ \t]*=[ \t]*\r?\n/g, "")
      .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  if (encoding === "base64") {
    const clean = body.replace(/[^A-Za-z0-9+/]/g, "");
    // A message cut off at the size limit can end in the middle of a group.
    body = atob(clean.slice(0, clean.length - (clean.length % 4 === 1 ? 1 : 0)));
  }
  return inCharset(toBytes(body), charset);
}

function split(raw) {
  const gap = /\r?\n\r?\n/.exec(raw);
  const head = (gap ? raw.slice(0, gap.index) : "").replace(/\r?\n[ \t]+/g, " ");
  const field = (name) => new RegExp(`^${name}:\\s*(.*)$`, "im").exec(head)?.[1].trim() ?? "";
  return { field, body: gap ? raw.slice(gap.index + gap[0].length) : raw };
}

function find(raw, depth = 0) {
  const { field, body } = split(raw);
  const type = field("content-type");
  const param = (name) =>
    new RegExp(`${name}\\s*=\\s*(?:"([^"]+)"|([^\\s;]+))`, "i").exec(type)?.slice(1).find(Boolean);
  if (/^attachment/i.test(field("content-disposition"))) return {};
  const boundary = param("boundary");
  if (/^multipart\//i.test(type) && boundary && depth < 8) {
    const found = {};
    for (const part of ("\n" + body).split("\n--" + boundary).slice(1)) {
      if (part.startsWith("--")) break;
      const inner = find(part.replace(/^[ \t]*\r?\n/, ""), depth + 1);
      found.plain ??= inner.plain;
      found.html ??= inner.html;
    }
    return found;
  }
  if (type && !/^text\/(?:plain|html)/i.test(type)) return {};
  const encoding = field("content-transfer-encoding").toLowerCase();
  const text = decoded(body, encoding, param("charset")).trim();
  if (!text) return {};
  return /^text\/html/i.test(type) || (!type && /<(?:html|body|div|p)\b/i.test(text))
    ? { html: text }
    : { plain: text };
}

export function stripHtml(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]{1,6});|&#(\d{1,7});/gi, (all, hex, dec) => {
      const code = hex ? parseInt(hex, 16) : Number(dec);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** The plain words of an email, or of its HTML when there are none. Empty when there are no words. */
export function extractTextBody(bytes) {
  const { plain, html } = find(binary(bytes));
  return (plain ?? (html ? stripHtml(html) : "")).trim();
}
