// Carries what someone typed on the website or in setup into the first form.
// It stays in this browser tab and is never sent anywhere by itself.
export type PasteKind = "unpaid" | "offer";
const keyFor = (kind: PasteKind) =>
  kind === "unpaid" ? "stackivo:collectant-paste" : "stackivo:offer-paste";
const LIMIT = 4000;

export function keepPaste(text: string, kind: PasteKind = "unpaid") {
  try {
    if (text.trim()) sessionStorage.setItem(keyFor(kind), text.trim().slice(0, LIMIT));
    else sessionStorage.removeItem(keyFor(kind));
  } catch {
    /* Storage can be blocked. The visitor can paste again. */
  }
}
export function readPaste(kind: PasteKind = "unpaid") {
  try {
    return sessionStorage.getItem(keyFor(kind)) ?? "";
  } catch {
    return "";
  }
}
