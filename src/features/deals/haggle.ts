import type { Read } from "./coach";
import { money, type Offer } from "./model";
import type { pricing } from "./terms";

const step = 50000;
const up = (value: number) => Math.ceil(value / step) * step;

export type Plan = { open: number; floor: number; reason: string; first: string };
/**
 * Where to start and where to stop. The first number leaves room to come down,
 * because the other side nearly always asks for less. The floor is private and
 * never appears in a message.
 */
export function plan(offer: Offer, calc: ReturnType<typeof pricing>): Plan {
  const floor = up(calc.target);
  const open = Math.max(up(calc.target * 1.2), up(offer.fee * 1.1));
  const under = offer.fee < calc.target;
  return {
    open,
    floor,
    reason: under
      ? "Their offer doesn’t cover your time and costs, so start higher and give something up only when they do too."
      : "Their offer already covers you. Ask for a little more once, and don’t lose the job over it.",
    first:
      "Thanks for thinking of me. For " +
      offer.scope.replace(/[.\s]+$/, "").replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()) +
      ", my fee is " +
      money(open) +
      ". If that’s above your budget, tell me the number you have and I’ll suggest what fits it.",
  };
}

type Rule = Read & { when: RegExp };
/** What clients say back, and an answer that doesn’t give money away. */
const rules: Rule[] = [
  {
    id: "exposure",
    when: /\b(?:exposure|visibility|portfolio|good for your (?:profile|page)|tag you|credits?)\b/i,
    means: "They’re offering attention instead of money.",
    next: "Thank them and go back to the fee. Attention can be extra. It can’t be the payment.",
    answer: {
      English:
        "Thanks, a tag would be a nice extra. I do paid work only, so shall we agree the fee first and add the tag on top?",
      Hinglish:
        "Thanks, tag extra mein accha rahega. Main sirf paid work karta/karti hoon, toh pehle fee final kar lein, tag uske upar add kar denge?",
    },
  },
  {
    id: "barter",
    when: /\b(?:barter|in exchange|free products?|gifting|product worth|hamper)\b/i,
    means: "They want to pay with products.",
    next: "A product doesn’t pay rent. If you truly want it, count only what you’d have paid for it, and ask for the rest in cash.",
    answer: {
      English:
        "Thanks for the offer. I don’t work on barter alone. I can do this for a fee, and the product can be on top. What budget can you set aside?",
      Hinglish:
        "Offer ke liye thanks. Main sirf barter par kaam nahi karta/karti. Fee ke saath kar sakte hain, product uske upar. Aap kitna budget rakh sakte hain?",
    },
  },
  {
    id: "future",
    when: /\b(?:(?:more|regular|long[- ]term|future|next) (?:work|projects?|campaigns?|collab\w*)|long[- ]term|aage (?:aur|bhi))\b/i,
    means: "They want a discount now for work that may never come.",
    next: "Turn the promise into the deal. A lower rate is fine for work they book today, not for work they mention.",
    answer: {
      English:
        "I’d love to work together long term. If you confirm three projects now, I can offer a package rate. For a single project, my fee stays as quoted.",
      Hinglish:
        "Long term kaam karna accha lagega. Agar aap abhi teen projects confirm karein toh package rate de sakta/sakti hoon. Ek project ke liye fee wahi rahegi.",
    },
  },
  {
    id: "cheaper",
    when: /\b(?:others?|someone else|another (?:creator|freelancer|designer|editor|agency)|market rate|cheaper|doosre|dusre)\b/i,
    means: "They’re comparing you with someone cheaper.",
    next: "Don’t match the price. Ask what the cheaper quote includes. It’s usually fewer changes or less usage.",
    answer: {
      English:
        "That’s fair to compare. Does their quote include the same deliverables, changes and usage? If your budget is lower, I can suggest a smaller version at that price.",
      Hinglish:
        "Compare karna theek hai. Kya unke quote mein same deliverables, changes aur usage included hain? Budget kam hai toh main us price par chhota version suggest kar sakta/sakti hoon.",
    },
  },
  {
    id: "fixed",
    when: /\b(?:(?:budget|rate|price) (?:is |hai )?(?:fixed|final|limited|tight|low|kam)|max(?:imum)? (?:budget|we can)|can['’]?t go (?:above|beyond|higher)|(?:our|the) (?:max|limit)|itna hi|bas itna|fixed budget|low budget|limited budget)\b/i,
    means: "They say the money can’t move.",
    next: "Then the work has to. Keep their price and take something out, so a lower fee never means the same job.",
    answer: {
      English:
        "Understood, let’s work with your budget. At that price I can do a smaller scope with one round of changes and organic use only. Shall I send that version?",
      Hinglish:
        "Samajh gaya/gayi, aapke budget mein hi karte hain. Is price par scope thoda chhota hoga, ek round changes aur sirf organic use. Woh version bhej doon?",
    },
  },
  {
    id: "discount",
    when: /\b(?:discount|reduce|lower|less|negotia\w+|best price|last price|kam kar\w*|kuch kam|thoda kam|too (?:high|much|expensive)|expensive|zyada|mehnga)\b/i,
    means: "They’re testing whether your price drops when asked.",
    next: "Never lower it for nothing. Trade: a lower fee for an advance, faster payment, or less work.",
    answer: {
      English:
        "I can look at the price if we adjust something. With full payment in advance I can take a little off, or we can reduce the deliverables. Which works better for you?",
      Hinglish:
        "Price dekh sakte hain agar kuch adjust karein. Full payment advance mein ho toh thoda kam kar sakta/sakti hoon, ya deliverables kam kar lete hain. Aapke liye kya better hai?",
    },
  },
  {
    id: "urgent",
    when: /\b(?:urgent\w*|asap|tomorrow|today itself|by tonight|jaldi|kal tak|aaj hi)\b/i,
    means: "They need it fast, and that’s worth money.",
    next: "Speed is your strongest card. Quote the rush separately and take an advance before you start.",
    answer: {
      English:
        "I can make that deadline. It means moving other work, so there’s a rush fee on top, and I start once the advance is in. Shall I send the final amount?",
      Hinglish:
        "Deadline ho jayegi. Uske liye doosra kaam shift karna padega, toh rush fee alag hogi aur advance aate hi start karunga/karungi. Final amount bhej doon?",
    },
  },
  {
    id: "rate-card",
    when: /\b(?:your (?:rates?|charges|commercials|quote|quotation)|rate card|share (?:your )?commercials|kitna (?:charge|loge|lenge)|charges? kya)\b/i,
    means: "They want your number before showing theirs.",
    next: "Ask for the brief and the budget first. If they insist, give your opening number, not your lowest.",
    answer: {
      English:
        "Happy to share. My fee depends on the deliverables, usage and timeline. Could you send those, and the budget range you have in mind?",
      Hinglish:
        "Zaroor. Fee deliverables, usage aur timeline par depend karti hai. Yeh details aur aapka budget range share kar dein?",
    },
  },
];

export function answerPushback(text: string): Read | null {
  const plain = text.replace(/\s+/g, " ").trim();
  if (!plain || plain.length > 4000) return null;
  const rule = rules.find((r) => r.when.test(plain));
  if (!rule) return null;
  const { id, means, next, answer } = rule;
  return { id, means, next, answer };
}
