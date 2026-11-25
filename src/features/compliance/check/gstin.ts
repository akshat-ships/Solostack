/**
 * GSTIN check-digit (15th character) validation. Pure.
 *
 * The format regex alone accepts most typos; the check digit catches a single
 * wrong character. Standard GSTN mod-36 algorithm: weights alternate 1, 2;
 * each product contributes floor(p / 36) + p % 36.
 */

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function gstinCheckDigit(first14: string): string | null {
  if (!/^[0-9A-Z]{14}$/.test(first14)) return null;
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const value = CHARS.indexOf(first14[i]);
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export function hasValidGstinChecksum(gstin: string | null | undefined): boolean {
  const g = (gstin ?? "").trim().toUpperCase();
  if (g.length !== 15) return false;
  return gstinCheckDigit(g.slice(0, 14)) === g[14];
}
