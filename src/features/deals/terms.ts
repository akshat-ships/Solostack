import { clausesIn, longWait } from "./clauses";
import { estimate, money, type Offer } from "./model";

export type Check = { field: "terms" | "scope" | "usage"; label: string; question: string };
// These are questions tied to the supplied text. A match does not establish
// what the original agreement says or whether a term is enforceable.
export function reviewChecks(offer: Offer): Check[] {
  const { terms, usage, scope } = offer;
  const checks: Check[] = [];
  if (!terms.trim())
    checks.push({
      field: "terms",
      label: "Payment timing missing",
      question: "What starts the payment period, and when will the transfer be due?",
    });
  else if (
    /\b(brand pays|client pays|brand payment|client payment|paid by (?:the )?(?:brand|client)|receipt of funds|pay.when.paid)\b/i.test(
      terms,
    )
  )
    checks.push({
      field: "terms",
      label: "Payment depends on another party",
      question: "Can we agree on a final payment date even if the brand pays later?",
    });
  else if (/\b(approval|sign.off|approved|accepted|acceptance)\b/i.test(terms))
    checks.push({
      field: "terms",
      label: "Approval starts the clock",
      question: "Who will confirm acceptance, and how long will their review take?",
    });
  if (/\b(unlimited|as many as needed|until satisfied)\b/i.test(scope))
    checks.push({
      field: "scope",
      label: "Revision limit",
      question: "Could we agree on a fixed number of edits and price extra changes separately?",
    });
  else if (!/\b(revisions?|edits?|changes?|rounds?)\b/i.test(scope))
    checks.push({
      field: "scope",
      label: "Editing scope",
      question: "How many rounds of changes should I include?",
    });
  if (!usage.trim())
    checks.push({
      field: "usage",
      label: "Usage missing",
      question: "Where will the work appear, for how long, and will it be used in ads?",
    });
  else {
    const permitted = usage
      .replace(
        /\b(?:no|without|excluding) (?:paid )?(?:ads?|advertising|promotion|usage|boosting|whitelisting|exclusivity)\b/gi,
        "",
      )
      .replace(/\bnon[ -]?exclusive\b/gi, "");
    if (/\b(perpetual|perpetuity|forever|buyout|all rights|unlimited usage)\b/i.test(permitted))
      checks.push({
        field: "usage",
        label: "Broad licence",
        question: "Could we limit the licence to named channels and a specific end date?",
      });
    if (
      /\b(paid (?:ads?|advertising|usage|media|promotion)|whitelisting|boosting|spark ads?|ad rights)\b/i.test(
        permitted,
      )
    )
      checks.push({
        field: "usage",
        label: "Paid distribution",
        question: "Could we confirm the ad channels and duration, then quote paid usage separately?",
      });
    if (/\b(exclusive|exclusivity|non[ -]?compete)\b/i.test(permitted))
      checks.push({
        field: "usage",
        label: "Competing work",
        question: "Which competitors are covered, and when does the restriction end?",
      });
  }
  for (const [field, text] of Object.entries({ terms, usage, scope }) as [Check["field"], string][])
    for (const c of clausesIn(text)) {
      const known =
        c.id === "pay-when-paid" && checks.some((k) => k.label === "Payment depends on another party");
      if (!known && !checks.some((k) => k.label === c.title))
        checks.push({ field, label: c.title, question: "Could we change this to: “" + c.ask + "”" });
    }
  const wait = longWait("Payment terms: " + terms);
  if (wait)
    checks.push({
      field: "terms",
      label: "You wait " + wait + " days to be paid",
      question: "Could we make this 30 days from the invoice date?",
    });
  return checks;
}

export function pricing(
  offer: Offer,
  hours: number,
  rate: number,
  costs: number,
  usage: number,
  exclusivity: number,
) {
  const production = estimate(offer.fee, hours, rate, costs);
  if (![usage, exclusivity].every((v) => Number.isSafeInteger(v) && v >= 0))
    throw Error("Check the usage and exclusivity amounts.");
  const extras = usage + exclusivity;
  const target = production.floor + extras;
  if (!Number.isSafeInteger(target)) throw Error("Check the total.");
  const room = Math.max(0, offer.fee - costs - extras);
  const covered = Math.floor((room * 4) / rate) / 4;
  return { production, extras, target, covered, gap: Math.max(0, target - offer.fee) };
}

export function proposal(
  offer: Offer,
  calc: ReturnType<typeof pricing>,
  mode: "scope" | "fee",
  ask?: number,
) {
  const checks = reviewChecks(offer);
  const timing = checks.find((c) => c.field === "terms")?.question;
  const question =
    mode === "fee"
      ? ask
        ? "For the scope we discussed, would " + money(ask) + " work for your budget?"
        : "Could we revisit the budget for this scope?"
      : calc.extras ||
          checks.some((c) => ["Broad licence", "Competing work", "Paid distribution"].includes(c.label))
        ? "If the budget is fixed, could we keep usage organic and non-exclusive, then quote additional rights separately?"
        : calc.gap
          ? "Could we keep the budget and reduce the deliverables or revision rounds?"
          : (checks.find((c) => c.field !== "terms")?.question ??
            "Could we confirm the final scope and payment schedule in writing?");
  return [question, timing].filter(Boolean).join(" ");
}
