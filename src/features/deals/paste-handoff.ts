// Carries what a visitor typed on the website into the first Collectant form.
// It stays in this browser tab and is never sent anywhere by itself.
const KEY = "stackivo:collectant-paste";
const LIMIT = 4000;

export function keepPaste(text: string) {
  try {
    if (text.trim()) sessionStorage.setItem(KEY, text.trim().slice(0, LIMIT));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* Storage can be blocked. The visitor can paste again. */
  }
}
export function readPaste() {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}
