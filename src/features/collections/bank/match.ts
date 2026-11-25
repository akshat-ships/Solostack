/**
 * Match bank credits to open invoices (Track 2.3). Pure.
 *
 * Nothing is recorded from here: the result is a proposal the user reviews.
 * Signals, strongest first: the client's own "I've paid" reference (UTR),
 * the invoice number in the narration, the exact amount plus the client's
 * name, the exact amount alone when only one invoice has it, and one credit
 * paying several invoices of the same client.
 */

import type { BankCredit } from "./parse";

export interface MatchableInvoice {
  id: string;
  invoiceNumber: string;
  clientId: string | null;
  /** Client name, company and business name — whatever might show in a narration. */
  clientNames: string[];
  issueDate: string;
  /** Cash payable now, after TDS the client is expected to deduct. */
  payableNow: number;
  /** Gross balance (what's owed if the client deducts no TDS). */
  balance: number;
}

export interface PendingClaimRef {
  claimId: string;
  invoiceId: string;
  amount: number;
  reference: string | null;
}

export type Confidence = "high" | "medium" | "low";

export interface Allocation {
  invoiceId: string;
  amount: number;
}

export type CreditMatch =
  | { credit: BankCredit; status: "already_recorded" }
  | { credit: BankCredit; status: "matched"; confidence: Confidence; why: string; allocations: Allocation[]; claimId: string | null }
  | { credit: BankCredit; status: "unmatched" };

const TOL = 1; // ₹1 rounding tolerance
const STOP = new Set([
  "private", "limited", "pvt", "ltd", "llp", "india", "the", "and", "company", "services", "solutions",
  "technologies", "technology", "tech", "global", "enterprises", "group", "consulting", "digital", "media",
  "studio", "studios", "labs", "ventures", "international", "corp", "corporation", "inc", "upi", "neft", "imps", "rtgs",
]);

const alnum = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const near = (a: number, b: number) => Math.abs(a - b) <= TOL;

export function nameTokens(names: string[]): string[] {
  const out = new Set<string>();
  for (const n of names) {
    for (const t of n.toLowerCase().split(/[^a-z0-9]+/)) {
      if (t.length >= 4 && !STOP.has(t) && !/^\d+$/.test(t)) out.add(t);
    }
  }
  return [...out];
}

/** Share of the client's distinctive name tokens found in the narration (0–1). */
export function nameScore(narration: string, names: string[]): number {
  const toks = nameTokens(names);
  if (toks.length === 0) return 0;
  const hay = narration.toLowerCase().replace(/[^a-z0-9]/g, " ");
  const squashed = alnum(narration);
  // Narrations truncate names ("ACME TECHNOLOG"); match a 5+ char prefix too.
  const hit = toks.filter((t) => hay.includes(t) || (t.length >= 6 && squashed.includes(t.slice(0, 6)))).length;
  return hit / toks.length;
}

function invoiceNumberIn(narration: string, invoiceNumber: string): boolean {
  const n = alnum(invoiceNumber);
  if (n.length < 4) return false;
  return alnum(narration).includes(n);
}

/** Exact-sum combinations of 2 or 3 invoices (same client), using payable-now or gross. */
function findCombo(amount: number, pool: MatchableInvoice[]): MatchableInvoice[] | null {
  const xs = pool.slice(0, 12);
  for (let i = 0; i < xs.length; i += 1)
    for (let j = i + 1; j < xs.length; j += 1) {
      const a = xs[i]!, b = xs[j]!;
      if (near(a.payableNow + b.payableNow, amount) || near(a.balance + b.balance, amount)) return [a, b];
      for (let k = j + 1; k < xs.length; k += 1) {
        const c = xs[k]!;
        if (near(a.payableNow + b.payableNow + c.payableNow, amount) || near(a.balance + b.balance + c.balance, amount)) return [a, b, c];
      }
    }
  return null;
}

export function matchCredits(args: {
  credits: BankCredit[];
  invoices: MatchableInvoice[];
  claims: PendingClaimRef[];
  /** Statement keys already imported, and payment references already in the ledger. */
  importedKeys: ReadonlySet<string>;
  recordedRefs: ReadonlySet<string>;
}): CreditMatch[] {
  const remaining = new Map(args.invoices.map((i) => [i.id, i.balance]));
  const byId = new Map(args.invoices.map((i) => [i.id, i]));
  const recorded = new Set([...args.recordedRefs].map(alnum).filter((r) => r.length >= 6));
  const usedClaims = new Set<string>();

  const open = (inv: MatchableInvoice) => (remaining.get(inv.id) ?? 0) > TOL;
  // Amount to apply to one invoice: all of it, capped at what's still owed.
  const alloc = (inv: MatchableInvoice, amount: number): Allocation => ({
    invoiceId: inv.id,
    amount: Math.round(Math.min(amount, remaining.get(inv.id) ?? 0) * 100) / 100,
  });
  const take = (a: Allocation[]) => a.forEach((x) => remaining.set(x.invoiceId, (remaining.get(x.invoiceId) ?? 0) - x.amount));

  // Strongest evidence first, so a weak guess can't take an invoice a strong
  // match needs. Pass 1 = claim/number, pass 2 = amount+name/combos, pass 3 = amount only.
  const results = new Map<number, CreditMatch>();
  const pending: number[] = [];
  args.credits.forEach((c, idx) => {
    const ref = c.utr ?? c.reference;
    if (args.importedKeys.has(c.key) || (ref && recorded.has(alnum(ref)))) {
      results.set(idx, { credit: c, status: "already_recorded" });
    } else pending.push(idx);
  });

  const pass = (fn: (c: BankCredit) => Omit<Extract<CreditMatch, { status: "matched" }>, "credit" | "status"> | null) => {
    for (const idx of pending) {
      if (results.has(idx)) continue;
      const c = args.credits[idx]!;
      const m = fn(c);
      if (m && m.allocations.length && m.allocations.every((a) => a.amount > 0)) {
        take(m.allocations);
        if (m.claimId) usedClaims.add(m.claimId);
        results.set(idx, { credit: c, status: "matched", ...m });
      }
    }
  };
  const eligible = (c: BankCredit) => args.invoices.filter((i) => open(i) && i.issueDate <= c.date);

  // 1a. Client's own payment report with the same UTR / reference.
  pass((c) => {
    const hay = alnum(`${c.utr ?? ""} ${c.reference ?? ""} ${c.narration}`);
    const claim = args.claims.find((cl) => {
      if (usedClaims.has(cl.claimId) || !cl.reference) return false;
      const r = alnum(cl.reference);
      return r.length >= 6 && hay.includes(r) && byId.get(cl.invoiceId) && open(byId.get(cl.invoiceId)!);
    });
    if (!claim) return null;
    return { confidence: "high", why: "Same reference as the client's payment report", allocations: [alloc(byId.get(claim.invoiceId)!, c.amount)], claimId: claim.claimId };
  });
  // 1b. Invoice number in the narration.
  pass((c) => {
    const hits = eligible(c).filter((i) => invoiceNumberIn(c.narration, i.invoiceNumber));
    if (hits.length === 1) {
      const inv = hits[0]!;
      const full = near(c.amount, inv.payableNow) || near(c.amount, inv.balance);
      return { confidence: full || c.amount < inv.balance ? "high" : "medium", why: `Narration mentions ${inv.invoiceNumber}`, allocations: [alloc(inv, c.amount)], claimId: null };
    }
    if (hits.length > 1) {
      const sum = hits.reduce((s, i) => s + i.payableNow, 0);
      const sumGross = hits.reduce((s, i) => s + i.balance, 0);
      if (near(sum, c.amount) || near(sumGross, c.amount)) {
        return { confidence: "high", why: `Narration mentions ${hits.map((h) => h.invoiceNumber).join(", ")}`, allocations: hits.map((h) => alloc(h, near(sum, c.amount) ? h.payableNow : h.balance)), claimId: null };
      }
    }
    return null;
  });
  // 2a. Exact amount + client name.
  pass((c) => {
    const hits = eligible(c)
      .filter((i) => near(c.amount, i.payableNow) || near(c.amount, i.balance))
      .map((i) => ({ i, s: nameScore(c.narration, i.clientNames) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || a.i.issueDate.localeCompare(b.i.issueDate));
    if (!hits.length) return null;
    const best = hits[0]!.i;
    return { confidence: "high", why: "Exact amount and client name in narration", allocations: [alloc(best, c.amount)], claimId: null };
  });
  // 2b. One credit paying several invoices of a client named in the narration.
  pass((c) => {
    const byClient = new Map<string, MatchableInvoice[]>();
    for (const i of eligible(c)) {
      if (!i.clientId || nameScore(c.narration, i.clientNames) === 0) continue;
      byClient.set(i.clientId, [...(byClient.get(i.clientId) ?? []), i]);
    }
    for (const pool of byClient.values()) {
      const combo = findCombo(c.amount, pool.sort((a, b) => a.issueDate.localeCompare(b.issueDate)));
      if (combo) {
        const net = near(combo.reduce((s, i) => s + i.payableNow, 0), c.amount);
        return { confidence: "medium", why: `Adds up to ${combo.length} invoices for this client`, allocations: combo.map((i) => alloc(i, net ? i.payableNow : i.balance)), claimId: null };
      }
    }
    return null;
  });
  // 3a. Exact amount, and only one open invoice has it.
  pass((c) => {
    const hits = eligible(c).filter((i) => near(c.amount, i.payableNow) || near(c.amount, i.balance));
    if (hits.length !== 1) return null;
    return { confidence: "medium", why: "Only open invoice for this exact amount", allocations: [alloc(hits[0]!, c.amount)], claimId: null };
  });
  // 3b. Client named, one open invoice for them, amount less than owed: a part payment.
  pass((c) => {
    const named = eligible(c).filter((i) => nameScore(c.narration, i.clientNames) >= 0.5);
    const clients = new Set(named.map((i) => i.clientId));
    if (named.length !== 1 || clients.size !== 1) return null;
    const inv = named[0]!;
    if (c.amount > inv.balance + TOL) return null;
    return { confidence: "low", why: "Client name in narration — looks like a part payment", allocations: [alloc(inv, c.amount)], claimId: null };
  });

  return args.credits.map((c, idx) => results.get(idx) ?? { credit: c, status: "unmatched" as const });
}
