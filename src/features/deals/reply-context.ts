// A literal quote can omit a negation, condition or the actual recipient.
// Use the whole short reply to withhold unsafe suggestions. This never
// establishes payment, a deadline or permission to resume contact.
import type { ExtractedCandidate } from "../collections/evidence-extraction";

export function paymentContext(reply: string) {
  const text = reply.trim().replace(/\s+/gu, " ");
  const conditional =
    /\b(?:if|unless|once|until|subject to|provided that|might|maybe|agar|jab tak)\b|अगर|जब तक/iu.test(
      text,
    );
  const brandMention = /\b(?:brand|client)\b|ब्रांड/iu.test(text);
  const brandPayment =
    /\b(?:brand|client) (?:has |had )?(?:already )?(?:paid us|paid the agency|sent us (?:the )?(?:funds|payment))\b|\bwe (?:have )?received (?:the )?(?:payment|funds) from (?:the )?(?:brand|client)\b|\bbrand (?:se (?:payment|paise) (?:aa gayi|aa gaye|mil gayi|mil gaye)|ne (?:payment kar di|paise bhej diye))\b|ब्रांड (?:से (?:पैसे मिल गए|भुगतान मिल गया)|ने (?:भुगतान कर दिया|पैसे भेज दिए))/iu.test(
      text,
    );
  const denied =
    /\b(?:(?:not|never|haven['’]t|hasn['’]t|didn['’]t) (?:yet |already )?(?:sent|transferred|paid|pay|made (?:the )?payment)|no payment (?:was |has been )?(?:sent|made)|(?:payment|transfer) (?:failed|bounced|reversed)|(?:was |has been )reversed|nahi|nahin|nhi)\b|नहीं/iu.test(
      text,
    );
  const paidSomeoneElse =
    /\b(?:paid|sent (?:payment|the payment) to|transferred (?:the )?(?:money|payment) to) (?:the |our )?(?:agency|brand|client|vendor|us|them)\b|\bpayment (?:has been |was )?(?:sent|transferred) to (?:us|them|the agency|the brand|the client)\b/iu.test(
      text,
    );
  const paidCreator =
    /\b(?:we|i) (?:have |had )?(?:already )?(?:paid you|sent you (?:the )?payment|(?:sent|transferred) (?:the )?payment to you)\b/iu.test(
      text,
    );
  const separateDenial =
    /\b(?:but |however,? )?we (?:have not|haven['’]t|did not|didn['’]t) (?:yet )?paid you\b/iu.test(
      text,
    );
  const upstream = brandPayment && !conditional && (!denied || separateDenial) && !text.includes("?");
  const withheldClaim = denied || conditional || ((brandMention || paidSomeoneElse) && !paidCreator);
  const withheldRefusal =
    conditional ||
    /\b(?:not refusing|did (?:not|never) refuse|never refused|didn['’]t refuse|not saying (?:we|i) (?:won['’]t|will not) pay)\b/iu.test(
      text,
    );
  const withheldDispute =
    /\b(?:(?:do not|don['’]t|never) dispute|no (?:open )?dispute|not (?:in dispute|disputed|disputing))\b/iu.test(
      text,
    );
  return { upstream, withheldClaim, withheldRefusal, withheldDispute, conditional };
}

export function consistentCandidates(text: string, candidates: ExtractedCandidate[]) {
  const context = paymentContext(text);
  return candidates.filter((candidate) => {
    switch (candidate.kind) {
      case "payment_claim":
        return !context.withheldClaim;
      case "refusal_reported":
        return !context.withheldRefusal;
      case "promise_candidate":
        return !context.conditional;
      case "dispute_reported":
        return !context.withheldDispute;
      case "blocker_reported":
        return candidate.blocker !== "agency_dependency" || !context.upstream;
      case "contact_objection":
        return true;
    }
  });
}
