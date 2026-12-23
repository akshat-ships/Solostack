import { suggestHistory, historyLabels } from "../collections/collectant-conversation";
import type { Change } from "./model";
import { paymentContext, consistentCandidates } from "./reply-context";
import { amountInRupees } from "./intake";
import type { ExtractedCandidate } from "../collections/evidence-extraction";
import type { ReplyPreview } from "../collections/collectant-reply";

export type UpdateEvent = Extract<Change, { type: "update" }>;
export type Hint = { label: string; action: UpdateEvent["action"]; blocker?: UpdateEvent["blocker"] };

// Disposable text only. No provider, ledger action, or automatic promise date.
export function reviewReply(text: string): Hint[] {
  const excerpt = text.replace(/\s+/g, " ").trim();
  if (!excerpt || excerpt.length > 380) return [];
  const hints: Hint[] = [];
  for (const { choice } of suggestHistory("Payer: " + excerpt)) {
    switch (choice) {
      case "objection":
        hints.push({ label: historyLabels[choice], action: "object" });
        break;
      case "claim":
      case "refusal":
      case "promise":
      case "dispute":
        hints.push({ label: historyLabels[choice], action: choice });
        break;
      case "approval_pending":
      case "agency_dependency":
      case "missing_document":
      case "cash_shortfall":
        hints.push({ label: historyLabels[choice], action: "blocker", blocker: choice });
        break;
    }
  }
  // Keep local Hindi and Hinglish suggestions narrow. Never read a statement
  // about the agency receiving funds as payment to the creator.
  const add = (hint: Hint) => {
    if (!hints.some((h) => h.action === hint.action && h.blocker === hint.blocker)) hints.push(hint);
  };
  if (
    /\b(?:contact|call|message|msg|follow[ -]?up|remind) (?:mat (?:karna|karo|karein|kijiye)|band karo)\b|(?:संपर्क|मैसेज|फ़ोन|फोन|कॉल) (?:मत |न )(?:करें|करना|करो|कीजिए)/iu.test(
      excerpt,
    )
  )
    add({ action: "object", label: historyLabels.objection });
  if (
    /\b(?:payment|paise) (?:nahi|nahin|nhi) (?:karenge|denge|karoonga|karunga|karungi)\b|(?:भुगतान|पैसे) नहीं (?:करेंगे|देंगे|करूँगा|करूँगी)/iu.test(
      excerpt,
    )
  )
    add({ action: "refusal", label: historyLabels.refusal });
  const dependency =
    /\bbrand (?:se|ki|ka) (?:abhi )?(?:payment|paise) (?:abhi )?(?:tak )?(?:nahi|nahin|nhi)\b|ब्रांड से (?:अभी )?(?:भुगतान|पैसे) नहीं/iu.test(
      excerpt,
    );
  if (dependency)
    add({ action: "blocker", blocker: "agency_dependency", label: historyLabels.agency_dependency });
  if (
    /\b(?:invoice|bill) (?:phir se|dobara|dubara) (?:bhejo|bhej|send)|(?:इनवॉइस|बिल) (?:दोबारा|फिर से) भेज/iu.test(
      excerpt,
    )
  )
    add({ action: "blocker", blocker: "missing_document", label: historyLabels.missing_document });
  if (
    !dependency &&
    !/\b(?:brand|client|agar|if|nahi|nahin|nhi|not)\b|ब्रांड|नहीं|अगर/iu.test(excerpt) &&
    /\b(?:payment (?:kar di|bhej di|kar diya)|paise bhej diye|transfer kar diya)\b|भुगतान कर दिया|पैसे भेज दिए/iu.test(
      excerpt,
    )
  )
    add({ action: "claim", label: historyLabels.claim });
  const context = paymentContext(excerpt);
  if (context.upstream) add({ action: "upstream", label: "Brand payment to agency reported" });
  return hints.filter(
    ({ action }) =>
      !(action === "claim" && context.withheldClaim) &&
      !(action === "promise" && context.conditional) &&
      !(action === "dispute" && context.withheldDispute) &&
      !(action === "refusal" && context.withheldRefusal),
  );
}

export type ReviewRequest = {
  id: string;
  entries: number;
  revision: number;
  day: string;
  excerpt: string;
  consent: boolean;
};
export type ReviewAction = (request: ReviewRequest) => Promise<ReplyPreview>;

// Keep the model's words visible, but map only to the same review options as
// the local checks. Never supply a cash amount, date or receipt from a model.
export function candidateHint(c: ExtractedCandidate): Hint {
  switch (c.kind) {
    case "payment_claim":
      return { action: "claim", label: historyLabels.claim };
    case "contact_objection":
      return { action: "object", label: historyLabels.objection };
    case "dispute_reported":
      return { action: "dispute", label: historyLabels.dispute };
    case "refusal_reported":
      return { action: "refusal", label: historyLabels.refusal };
    case "promise_candidate":
      return { action: "promise", label: historyLabels.promise };
    case "blocker_reported":
      return { action: "blocker", blocker: c.blocker, label: historyLabels[c.blocker] };
  }
}

export function mergedHints(text: string, candidates: ExtractedCandidate[]) {
  const hints = reviewReply(text);
  for (const candidate of consistentCandidates(text, candidates)) {
    const hint = candidateHint(candidate);
    if (!hints.some((h) => h.action === hint.action && h.blocker === hint.blocker)) hints.push(hint);
  }
  return hints;
}

export type ReplySplit = { disputed: number; accepted: number };

// A complete, two-part statement only. The amount parser requires an explicit
// INR marker on each side. A condition, extra claim, objection, sign-off or
// third amount leaves both fields blank for the creator to check manually.
export function replySplit(text: string, balance: number): ReplySplit | null {
  if (text.length > 380) return null;
  const message = text.trim().replace(/[.।]$/u, "").replace(/\s+/gu, " ");
  const clauses = message
    .replace(/\bRs\. (?=\d)/giu, "Rs ")
    .split(/(?:,? (?:but|and|और|लेकिन) |[.;।,] )/iu);
  if (clauses.length !== 2) return null;
  let disputed: number | null = null,
    accepted: number | null = null;
  for (const [i, clause] of clauses.entries()) {
    const labelled = /^(?:amount )?(disputed|accepted|विवादित राशि|स्वीकृत राशि)\s*:\s*(.+)$/iu.exec(
      clause,
    );
    const statement = /^(?:(we|i) )?(dispute|accept) (.+)$/iu.exec(clause);
    if (!labelled && (!statement || (!i && !statement[1]))) return null;
    const kind = labelled?.[1] ?? statement?.[2];
    const value = amountInRupees(labelled?.[2] ?? statement?.[3] ?? "");
    if (!kind || !value) return null;
    if (/^(?:dispute|disputed|विवादित राशि)$/iu.test(kind)) disputed = value;
    else accepted = value;
  }
  if (!disputed || !accepted || disputed + accepted > balance) return null;
  return { disputed, accepted };
}

// Only present choices that can be confirmed in the current state. If more
// facts are present than fit in one change, handle contact and bank checks
// first. Never infer a receipt, contact permission or settlement from text.
export function mixedReplyReview(hints: Hint[], allowed: UpdateEvent["action"][]) {
  if (hints.length < 2) return null;
  const has = (action: UpdateEvent["action"]) =>
    hints.some((h) => h.action === action) && allowed.includes(action);
  if (!hints.some((h) => h.action === "object")) {
    if (has("claim") && hints.some((h) => h.action === "upstream"))
      return { action: "claim", label: "Check transfer to me", stopContact: false, more: true } as const;
    return null;
  }
  if (has("claim") && allowed.includes("objectClaim"))
    return {
      action: "objectClaim",
      label: "Review both updates",
      stopContact: false,
      more: hints.length > 2,
    } as const;
  if (has("object")) {
    if (hints.length === 2 && has("dispute"))
      return {
        action: "dispute",
        label: "Review dispute and stop request",
        stopContact: true,
        more: false,
      } as const;
    if (hints.length === 2 && has("refusal"))
      return {
        action: "refusal",
        label: "Review refusal and stop request",
        stopContact: true,
        more: false,
      } as const;
    return { action: "object", label: "Review stop request", stopContact: false, more: true } as const;
  }
  // The objection already exists on this case. Preserve it and offer only
  // the remaining eligible issue, with a transfer check taking priority.
  if (has("claim"))
    return {
      action: "claim",
      label: "Check reported transfer",
      stopContact: false,
      more: hints.length > 2,
    } as const;
  if (hints.length === 2 && has("dispute"))
    return { action: "dispute", label: "Review dispute", stopContact: false, more: false } as const;
  if (hints.length === 2 && has("refusal"))
    return { action: "refusal", label: "Review refusal", stopContact: false, more: false } as const;
  return null;
}
