export type Risk = "high" | "medium";
export type Finding = {
  id: string;
  risk: Risk;
  title: string;
  why: string;
  ask: string;
  /** Their own words. Missing when the problem is that nothing is said. */
  quote?: string;
};
type Clause = Omit<Finding, "quote"> & { when: RegExp; unless?: RegExp };

const clauses: Clause[] = [
  {
    id: "pay-when-paid",
    risk: "high",
    when: /\b(?:subject to|upon|after|within [^.;]{0,30}? of|on|once|when|until)\b[^.;]{0,40}\b(?:receipt|receiving|received|receives|realisation|realization|clearance|paid|pays)\b[^.;]{0,50}\b(?:brand|end[ -]client|client|customer|advertiser|principal|third party)\b|\b(?:brand|end[ -]client|advertiser|client) (?:pays|has paid|releases|clears)\b/i,
    title: "You get paid only after someone else pays them",
    why: "If the brand pays late, or never pays, you wait too. You can’t chase the brand yourself.",
    ask: "Payment will be made within 30 days of invoice, whether or not the Agency has been paid by its client.",
  },
  {
    id: "ip-early",
    risk: "high",
    when: /\b(?:intellectual property|copyright|ownership|all rights|work product|title)\b[^.;]{0,120}\b(?:vest|vests|belong|belongs|assign|assigns|assigned|transfer|transfers|transferred)\b[^.;]{0,120}|\bwork (?:made )?for hire\b/i,
    unless:
      /\b(?:full|final|complete) (?:and final )?payment|\bupon payment|\bafter payment|\bon payment|\breceipt of (?:full )?payment/i,
    title: "They own your work before they pay for it",
    why: "Holding the rights until you’re paid is your strongest reason for them to pay on time.",
    ask: "All rights transfer to the Client only when the full fee has been received.",
  },
  {
    id: "indemnity",
    risk: "high",
    when: /\bindemnif(?:y|ies|ied)\b|\bhold harmless\b/i,
    unless: /\b(?:not exceed|limited to|capped at|maximum of|up to the fees?)\b/i,
    title: "You cover their losses, with no limit",
    why: "One claim could cost far more than the whole project pays you.",
    ask: "The Freelancer’s total liability under this agreement is limited to the fees paid for this project.",
  },
  {
    id: "cancel",
    risk: "high",
    when: /\bno (?:payment|fees?|compensation)\b[^.;]{0,60}\b(?:cancel|terminat|postpone|not used|rejected)|\bterminate\b[^.;]{0,80}\b(?:any time|without (?:notice|cause|reason|liability)|sole discretion)|\b(?:cancel|cancelled|cancellation)\b[^.;]{0,60}\b(?:without (?:payment|liability)|no payment)/i,
    title: "They can cancel and pay nothing",
    why: "You could finish most of the work and have no right to be paid for it.",
    ask: "If the Client cancels, it will pay for all work done so far, and at least 50% of the total fee.",
  },
  {
    id: "penalty",
    risk: "high",
    when: /\b(?:penalty|penalties|liquidated damages|deduct(?:ed|ion)?)\b[^.;]{0,80}\b(?:delay|late|day|week|deadline|missed)\b|\b(?:delay|late)\b[^.;]{0,60}\b(?:penalty|penalties|liquidated damages|deduct)/i,
    title: "You pay a penalty for delays",
    why: "Delays often come from late feedback or missing material on their side.",
    ask: "No penalty applies when the delay comes from the Client’s feedback, approvals or materials. Any penalty is limited to 5% of the fee.",
  },
  {
    id: "revisions",
    risk: "high",
    when: /\bunlimited (?:number of )?(?:revisions?|changes|edits|iterations|rounds)|\b(?:until|to) (?:the )?(?:client|company|brand|agency)?(?:['’]s)? ?(?:full |complete |sole )?satisf(?:ied|action)\b|\bas many (?:revisions|changes)/i,
    title: "Changes with no limit",
    why: "The fee is fixed but the work isn’t. Every extra round cuts what you earn an hour.",
    ask: "The fee includes two rounds of changes. Extra rounds are charged separately, agreed in writing first.",
  },
  {
    id: "acceptance",
    risk: "medium",
    when: /\b(?:payment|fees?|invoice|payable)\b[^.;]{0,80}\b(?:approval|acceptance|sign[ -]?off|satisfaction)\b/i,
    unless:
      /\bdeemed (?:accepted|approved|acceptance)|\bwithin \d+ (?:working |business )?days of (?:delivery|submission)/i,
    title: "Payment waits for their approval, with no time limit",
    why: "If nobody approves the work, your payment never becomes due.",
    ask: "Work is treated as accepted if the Client gives no written feedback within 5 working days of delivery.",
  },
  {
    id: "forever",
    risk: "medium",
    when: /\b(?:perpetual|perpetuity|perpetually|irrevocable|in all media|all media now known|buy ?out|unlimited usage)\b/i,
    title: "They can use your work forever",
    why: "A year of paid ads is worth much more than one post. This gives it all away for one fee.",
    ask: "The Client may use the work on the agreed channels for 6 months. Longer use or paid ads are priced separately.",
  },
  {
    id: "exclusive",
    risk: "medium",
    when: /\b(?:exclusivity|exclusive basis|non[ -]?compete|shall not (?:work|collaborate|engage|promote)[^.;]{0,40}\bcompet)/i,
    unless: /\bnon[ -]?exclusive\b/i,
    title: "You can’t work with others",
    why: "You may have to turn down paid work, so this should have its own price.",
    ask: "Exclusivity covers only the competitors named in writing, ends 30 days after the work goes live, and is paid for separately.",
  },
  {
    id: "non-solicit",
    risk: "medium",
    when: /\b(?:non[ -]?solicit\w*|not (?:directly or indirectly )?(?:solicit|approach|contact)[^.;]{0,50}\b(?:clients?|customers?|brands?))/i,
    title: "You can’t work directly with their clients",
    why: "Common with agencies, but it shouldn’t cover brands you already know or last for years.",
    ask: "This applies for 6 months, and only to clients the Agency introduced to the Freelancer.",
  },
  {
    id: "renew",
    risk: "medium",
    when: /\b(?:auto(?:matically)?[ -]?renew\w*|renew(?:s|ed)? automatically)\b/i,
    title: "It renews by itself",
    why: "You could be held to the same rate for another year.",
    ask: "The agreement ends on the end date. Any renewal is agreed in writing, with a new fee.",
  },
  {
    id: "change-terms",
    risk: "medium",
    when: /\b(?:amend|modify|change|revise)\b[^.;]{0,60}\b(?:any time|sole discretion|without (?:prior )?notice)\b/i,
    title: "They can change the terms on their own",
    why: "What you sign today may not be what applies next month.",
    ask: "Changes apply only when both sides agree in writing.",
  },
  {
    id: "abroad",
    risk: "medium",
    when: /\b(?:courts?|jurisdiction|governing law|governed by|laws|seat of arbitration|arbitrat\w+)\b[^.;]{0,60}\b(?:Singapore|England|United Kingdom|UK|Delaware|New York|California|Dubai|UAE|Hong Kong|Ireland|Netherlands|Australia|Canada|Germany)\b/i,
    title: "Disputes are settled in another country",
    why: "Going there would cost more than most projects are worth, so you’d have no real way to claim.",
    ask: "This agreement is governed by the laws of India, and the courts in the Freelancer’s city have jurisdiction.",
  },
];

const days = (text: string) => {
  const found = [
    ...text.matchAll(
      /\b(?:net[ -]?(\d{2,3})|(\d{2,3})\)? ?(?:\([a-z -]+\) ?)?(?:calendar |working |business )?days)\b/gi,
    ),
  ]
    .filter((m) => {
      const near = text.slice(Math.max(0, m.index - 110), m.index + 110);
      return m[1] || /\b(?:pay|paid|payment|payable|invoice|fees?|remit)/i.test(near);
    })
    .map((m) => ({ n: Number(m[1] ?? m[2]), at: m.index }));
  return found.sort((a, b) => b.n - a.n)[0];
};

/** Sentences, without breaking on "Rs." or clause numbers such as "4.2". */
function sentences(text: string) {
  return text
    .replace(/\bRs\.\s*/gi, "Rs ")
    .replace(/\r/g, "")
    .split(/(?<=[a-z)”"'’%\d][.;])\s+(?=[A-Z(“"\d])|\n+/u)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length > 8);
}
const short = (s: string) => (s.length > 260 ? s.slice(0, 257).replace(/\s+\S*$/, "") + "…" : s);

export const longest = 60_000;
const saved = [
  "pay-when-paid",
  "ip-early",
  "indemnity",
  "cancel",
  "penalty",
  "non-solicit",
  "renew",
  "change-terms",
  "abroad",
];
/** The same clauses, looked for in the short terms saved with an offer. */
export const clausesIn = (text: string) =>
  clauses.filter(
    (c) => saved.includes(c.id) && sentences(text).some((s) => c.when.test(s) && !c.unless?.test(s)),
  );
export const longWait = (text: string) => {
  const wait = days(text);
  return wait && wait.n > 45 ? wait.n : null;
};
export const watchedClauses = clauses.map(({ title, why }) => [title, why] as const);

/**
 * Reads a whole agreement for wording that commonly costs freelancers money.
 * It matches words, so it can miss a clause or flag a harmless one, and it
 * says nothing about whether a term is enforceable.
 */
export function readAgreement(text: string): Finding[] {
  const body = text.slice(0, longest).replace(/\bRs\.\s*/gi, "Rs ");
  if (body.trim().length < 40) return [];
  const lines = sentences(body);
  const found: Finding[] = [];
  for (const { when, unless, ...c } of clauses) {
    const line = lines.find((s) => when.test(s) && !unless?.test(s));
    if (line) found.push({ ...c, quote: short(line) });
  }
  const wait = days(body);
  if (wait && wait.n > 45) {
    const start =
      body
        .slice(0, wait.at)
        .split(/(?<=[.;])\s|\n/)
        .join("\n")
        .lastIndexOf("\n") + 1;
    found.push({
      id: "slow-pay",
      risk: "high",
      title: "You wait " + wait.n + " days to be paid",
      why: "If you had Udyam registration when you did the work, the law may limit this to 45 days. Ask your CA whether that covers you.",
      ask: "Payment is due within 30 days of the invoice date.",
      quote: short(sentences(body.slice(start, start + 400))[0] ?? ""),
    });
  }
  const absent = (id: string, risk: Risk, title: string, why: string, ask: string, pattern: RegExp) => {
    if (!pattern.test(body)) found.push({ id, risk, title, why, ask });
  };
  if (!wait)
    absent(
      "no-date",
      "high",
      "No payment date",
      "Without a date, nothing is ever late.",
      "Payment is due within 15 days of the invoice date.",
      /\b(?:payment|payable|paid|due)\b[^.;\n]{0,60}\b(?:\d{1,2} (?:\([a-z]+\) )?(?:working |business )?days|within \w+ days|on (?:signing|delivery|receipt of (?:the )?invoice)|by \d)/i,
    );
  absent(
    "no-advance",
    "medium",
    "No advance",
    "You carry all the risk until the end.",
    "50% of the fee is paid before work starts, and the balance on delivery.",
    /\badvance|\bupfront|\bup front|\bon signing|\bbefore (?:work|the work|commencement)|\bdeposit\b|\bmilestone/i,
  );
  absent(
    "no-late-fee",
    "medium",
    "No cost to them for paying late",
    "Paying you late is free, so you go to the end of the queue.",
    "Late payments carry interest of 1.5% a month until paid.",
    /\binterest\b|\blate (?:payment )?fees?\b/i,
  );
  if (!found.some((f) => f.id === "revisions"))
    absent(
      "no-revisions",
      "medium",
      "No number of changes",
      "They can keep asking for more and call it part of the job.",
      "The fee includes two rounds of changes. Extra rounds are charged separately.",
      /\b(?:revisions?|rounds?|iterations?)\b/i,
    );
  return found.sort((a, b) => Number(a.risk === "medium") - Number(b.risk === "medium"));
}

export function replyToAgreement(findings: Finding[]) {
  return (
    "Thanks for sending the agreement. I’m keen to start. Before I sign, could we update these points?\n\n" +
    findings
      .map((f, i) => i + 1 + ". " + f.title + ". Suggested wording: “" + f.ask + "”")
      .join("\n\n") +
    "\n\nHappy to talk through any of these."
  );
}
