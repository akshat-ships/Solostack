// Shared local and server checks. Masking is a convenience for reviewing a
// short excerpt, never a claim that names or every identifier have been removed.
const removed = "[removed]";
const normalise = (text: string) => text.normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF]/gu, "");

function mask(text: string) {
  return text
    .replace(/(?:https?:\/\/|upi:\/\/|www\.)[^\s]+/giu, removed)
    .replace(/[^\s@]+@[^\s@]+/gu, removed)
    .replace(
      /\b(?:utr|(?:upi|bank|payment|transfer|transaction|txn)\s*(?:ref(?:erence)?|id|number|no\.?))\s*(?:is\s+)?[:#=-]?\s*(?=[\w/-]*\d)[\w/-]+(?:[ \t]+[\d/-]+)*/giu,
      removed,
    )
    .replace(/\b(?:[A-Z]{4}0[A-Z\d]{6}|(?:\d{2})?[A-Z]{5}\d{4}[A-Z](?:[A-Z\d]Z[A-Z\d])?)\b/giu, removed)
    .replace(/\+?(?:\p{Nd}[\s().+-]*){9,}\p{Nd}/gu, removed);
}

// Do not guess where a password, account number or multipart reference ends.
// Leave these for manual editing and block any external request in the meantime.
const requiresManualEdit =
  /@|https?:\/\/|upi:\/\/|www\.|\b(?:password|passcode|otp|api[ _-]?key|account (?:number|no)|a\/c\s*(?:no|number)|card (?:number|no)|ifsc|utr|upi pin|cvv|aadhaar|pan number|gstin)\b|\b(?:upi|bank|payment|transfer|transaction|txn)\s*(?:ref(?:erence)?|id)\b\s*[:#=]|(?:ओटीपी|खाता संख्या|पासवर्ड)/iu;

export function replyPrivacy(text: string) {
  const cleaned = normalise(text);
  const masked = mask(cleaned);
  const changed = masked !== cleaned;
  return {
    sensitive: changed || requiresManualEdit.test(cleaned),
    suggestion: changed && masked.length <= 380 ? masked : null,
  };
}
