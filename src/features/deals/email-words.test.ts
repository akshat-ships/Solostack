import assert from "node:assert/strict";
import { test } from "node:test";
import { extractTextBody } from "../../../infra/cloudflare-email-worker/mime.mjs";

const mail = (...lines: string[]) => new TextEncoder().encode(lines.join("\r\n"));
const base64 = (text: string) => Buffer.from(text, "utf8").toString("base64");
const said = "₹45,000 शुक्रवार तक भेज देंगे";

test("a rupee sign and Hindi arrive as they were written, however the email was packed", () => {
  const quoted = [...Buffer.from(said, "utf8")]
    .map((b) => "=" + b.toString(16).toUpperCase().padStart(2, "0"))
    .join("");
  for (const [how, body] of [
    ["quoted-printable", quoted.replace(/(.{72})/g, "$1=\r\n").replace(/=(\w?)=\r\n(\w)/g, "=$1$2")],
    ["base64", base64(said).replace(/(.{40})/g, "$1\r\n")],
    ["8bit", said],
  ])
    assert.equal(
      extractTextBody(
        mail(
          "Content-Type: text/plain;",
          ' charset="UTF-8"',
          `Content-Transfer-Encoding: ${how}`,
          "",
          body,
        ),
      ),
      said,
      how,
    );
});

test("the words are found beside an attachment, and the attachment is never read as the reply", () => {
  const raw = mail(
    "Subject: Re: Payment",
    'Content-Type: multipart/mixed; boundary="out"',
    "",
    "--out",
    "Content-Type: multipart/alternative; boundary=in",
    "",
    "--in",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64("Paid today, UTR attached"),
    "--in",
    "Content-Type: text/html",
    "",
    "<p>Paid today</p>",
    "--in--",
    "--out",
    "Content-Type: text/plain",
    "Content-Disposition: attachment; filename=notes.txt",
    "",
    "never read this",
    "--out--",
  );
  assert.equal(extractTextBody(raw), "Paid today, UTR attached");
});

test("an email with only HTML gives its words, and one with only a picture gives none", () => {
  const html = mail(
    "Content-Type: text/html; charset=utf-8",
    "",
    "<p>Will pay &#8377;500 &amp; GST</p>",
  );
  assert.equal(extractTextBody(html), "Will pay ₹500 & GST");
  const picture = mail("Content-Type: image/png", "Content-Transfer-Encoding: base64", "", "iVBORw0K");
  assert.equal(extractTextBody(picture), "");
  const odd = mail("Content-Type: text/plain; charset=made-up", "", "Hello");
  assert.equal(extractTextBody(odd), "Hello");
});
