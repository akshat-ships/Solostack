import { calendarDate, inspectIntake, titles, type Suggestion } from "./intake";
import { blockers, firstResponses, money } from "./model";
import { coachReply } from "./coach";
import { parseMinor } from "../collections/collectant-workflow";

export type Hint = keyof typeof blockers | keyof typeof firstResponses;
export type Reading = {
  found: Pick<Suggestion, "key" | "value" | "display">[];
  warnings: string[];
  /** What the client says is going on, for a payment that is late. */
  hint?: { value: Hint; line: string };
};

const count = "(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|a|an)";
const things =
  "(?:page (?:website|site|deck|brochure)|reels?|videos?|films?|shorts?|posts?|carousels?|captions?|stor(?:y|ies)|episodes?|podcasts?|photos?|images?|logos?|banners?|illustrations?|articles?|blogs?|pages?|websites?|landing pages?|decks?|designs?|cutdowns?|edits?|integrations?)";
// Most people type "15k" or "budget 40000" with no rupee sign.
const plainAmounts =
  /(?<![\d.,$€£\-–])(?:(\d+(?:\.\d{1,2})?)\s*(k\b|lakhs?\b|lacs?\b)|(\d{1,3}(?:,\d{2,3})+)|(?<=\b(?:budget|fee|pay|offer|commercials?|charges?|amount|around|of|is|for|:)\s*(?:around |about |is |of |: ?)?)(\d{4,7}))(?!\s*(?:followers|views|subs|subscribers|likes|reach|impressions|people|words|users|[-–/]|\d))/gi;
const range = /\d\s*(?:k|lakh)?\s*(?:-|–|to)\s*\d+(?:\.\d+)?\s*(?:k\b|lakhs?\b|lacs?\b)/i;
const amounts = /(?:₹|\bINR|\bRs\.?)\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k\b|lakhs?\b|lacs?\b|l\b)?/gi;

// Money described as already sent. "Will be paid" and "hasn't paid" don't count.
const arrived =
  /(?<!\b(?:be|get|not|never|yet to|to be)\s|n['’]t\s)\b(?:paid|transferred|credited|received|released)\b/i;

function rupees(digits: string, unit = "") {
  const scale = /^k/i.test(unit) ? 1000 : unit ? 100000 : 1;
  try {
    const value = parseMinor(digits.replaceAll(",", ""));
    const minor = Math.round(value * scale);
    return Number.isSafeInteger(minor) ? minor : null;
  } catch {
    return null;
  }
}
const first = (text: string, pattern: RegExp) => {
  const value = pattern.exec(text)?.[0].replace(/\s+/g, " ").trim();
  return value && value.length <= 160 ? value : undefined;
};

/** The other person's name in a pasted chat. Two different names is a guess, so neither is used. */
function sender(lines: string[]) {
  const names = new Set<string>();
  for (const line of lines) {
    const plain = line.replace(/^\[?[\d/.,: \-]+(?:[ap]m)?\]?\s*[-–]?\s*/i, "");
    const match = /^([\p{Lu}][\p{L}\d&.'’ ]{1,38}?):\s+\S/u.exec(plain);
    if (!match) continue;
    const name = match[1].trim();
    if (
      /^(me|you|i|fee|usage|payment|terms|work|scope|note|re|fwd|subject|total|due|from|to|date|deliverables|commercials?|budget|brief|timeline|exclusivity|hi|hey|hello|thanks)$/i.test(
        name,
      )
    )
      continue;
    names.add(name);
  }
  return names.size === 1 ? [...names][0] : undefined;
}

const reasons: [RegExp, Hint, string][] = [
  [
    /\b(?:already (?:paid|transferred|sent)|payment (?:is )?(?:done|made|sent)|has been (?:paid|transferred))\b/i,
    "claim",
    "They say it’s already paid",
  ],
  [/\bapprov(?:al|als|e|er|ed|ing)\b|\bsign[ -]?off\b/i, "approval_pending", "It’s stuck in approvals"],
  [
    /\b(?:send|share|need|missing|resend)\b[^.\n]{0,40}\b(?:invoice|gst|pan|bank details|po number|purchase order|document)\b/i,
    "missing_document",
    "They need a document from you",
  ],
  [
    /\b(?:waiting (?:for|on)|until|once|when)\b[^.\n]{0,30}\b(?:brand|end client|our client)\b|\b(?:brand|client) (?:hasn['’]?t|has not|yet to|is yet to) (?:paid|pay|release|released)\b/i,
    "agency_dependency",
    "They’re waiting for the brand to pay",
  ],
  [
    /\bcash ?flow\b|\bshort (?:of|on) (?:cash|funds)\b|\bfunds? (?:are |is )?tight\b/i,
    "cash_shortfall",
    "They’re short of cash",
  ],
];

/**
 * Reads a pasted message the way someone would skim it. Labelled lines win. For
 * ordinary sentences it picks out only what is stated once and plainly, and the
 * person checks every field before anything is saved.
 */
export function readMessage(raw: string, unpaid: boolean): Reading {
  // A brief typed as one paragraph still has labels inside it.
  const text = raw.replace(
    /([.;])[ \t]+(?=(?:deliverables|commercials?|budget|fee|payment|usage|exclusivity|timeline)\b[^.\n]{0,20}(?::|\d))/gi,
    "$1\n",
  );
  const labelled = inspectIntake(text, unpaid);
  if (!text.trim() || text.length > 4000 || /[\p{Cf}\uFFFD]/u.test(text))
    return { found: [], warnings: labelled.warnings };
  const found: Reading["found"] = labelled.suggestions.map(({ key, value, display }) => ({
    key,
    value,
    display,
  }));
  const warnings = labelled.warnings.filter((w) => !w.startsWith("No labelled fields"));
  const unsure = (key: Suggestion["key"]) => warnings.some((w) => w.startsWith(titles[key]));
  const add = (key: Suggestion["key"], value?: string, display = value) => {
    if (value && !unsure(key) && !found.some((f) => f.key === key))
      found.push({ key, value, display: display! });
  };

  add("payer", sender(text.split(/\r?\n/)));

  const cash = unpaid ? "balance" : "fee";
  if (!found.some((f) => f.key === cash) && !unsure(cash)) {
    const seen = new Set<number>();
    for (const [, digits, unit] of text.matchAll(amounts)) {
      const minor = rupees(digits, unit);
      if (minor) seen.add(minor);
    }
    if (!seen.size) {
      if (range.test(text))
        warnings.push("They gave a range. Type the amount you’re working with below.");
      else
        for (const [, short, unit, commas, plain] of text.matchAll(plainAmounts)) {
          const minor = rupees(short ?? commas ?? plain, unit);
          if (minor) seen.add(minor);
        }
    }
    if (seen.size && unpaid && arrived.test(text))
      // "We paid ₹20,000" is money that came in, not what's left.
      warnings.push("That amount may already be paid. Type what they still owe.");
    else if (seen.size === 1) {
      const [minor] = seen;
      add(cash, String(minor / 100), money(minor));
    } else if (seen.size > 1)
      warnings.push("There’s more than one amount here. Type the right one below.");
  }

  add(
    "scope",
    first(
      text,
      new RegExp(
        `(?<![\\d,.₹])\\b${count}\\s+(?:(?!(?:for|of|by|to|and|is|in|on)\\s)[\\p{L}-]+\\s+){0,2}?${things}\\b(?:\\s*(?:\\+|,|&|and)\\s*${count}\\s+(?:[\\p{L}-]+\\s+)?${things}\\b)*`,
        "iu",
      ),
    ),
  );

  if (unpaid) {
    const due = /\b(?:due|by|before)\s+(?:on\s+)?(\d{1,2} \p{L}{3,9},? \d{4}|\d{4}-\d{2}-\d{2})/iu.exec(
      text,
    );
    const day = due && calendarDate(due[1].replace(",", ""));
    if (day) add("due", day);
    const reason = reasons.find(([pattern]) => pattern.test(text));
    // "Approved, but we will cut TDS" is about the TDS, not a missing approval.
    if (reason && coachReply(text)?.id !== "tds") return { found, warnings, hint: { value: reason[1], line: reason[2] } };
    const heard = coachReply(text);
    const value = heard?.update?.blocker ?? heard?.update?.action;
    return {
      found,
      warnings,
      hint:
        heard && value && (value in blockers || value in firstResponses)
          ? { value: value as Hint, line: heard.means.replace(/\.$/, "") }
          : undefined,
    };
  }

  add(
    "usage",
    first(
      text,
      new RegExp(
        `\\b${count}[ -]?(?:months?|years?|weeks?|days?)(?: of)?(?: paid| organic| digital| ad)* usage\\b|\\b(?:usage|licen[cs]e)[^.,\\n]{0,40}?(?:\\d+ (?:months?|years?|days?)|perpetuity|perpetual|forever)\\b|\\b(?:full buyout|perpetual usage|all rights)\\b`,
        "i",
      ),
    ),
  );
  add(
    "terms",
    first(
      text,
      /\bpa(?:yment|id|y)\b[^.\n]{0,40}?\b\d+ days?\b[^.,\n]{0,40}|\bnet[ -]?\d+\b|\b\d+% (?:advance|upfront|on signing)\b[^.\n]{0,60}/i,
    ),
  );
  return { found, warnings };
}
