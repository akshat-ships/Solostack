import type { Act, Mail, Situation } from "./autopilot";
import type { Move } from "./collect-rules";
import { badRewrite } from "./guard";
import type { Kind } from "./reply-reading";

/**
 * How Collectant sounds. The step is already decided; this says it the way a thoughtful person
 * would, in the client's own language. Written by hand, so it is the same quality when the AI is
 * down, and it is the example the AI gets when it isn't. Every line still passes the fixed rules.
 */
type Send = Extract<Act, { do: "send" }>;
type Lang = "en" | "hi";
type W = { it: string; who: string; papers: string; day: string; due: string };
type Lines = Record<Lang, ((w: W) => string)[]>;

const hinglish =
  /\b(?:hai|hain|nahi|nahin|nhi|karo|karna|karenge|karte|kardenge|kal|abhi|thoda|bhai|haan|haa|jayega|jaega|gaya|gayi|kab|kya|kyun|kyu|mein|bhi|toh|yaar|paise|paisa|denge|dega|dunga|raha|rahe|rahi|bhej\w*|pakka|samjho|samajh\w*|matlab|wala|aaya|aate|hua|hui|theek|thik|bilkul|jaldi|baad|agle|hafte|mahine|sabki|liye|kuch|aap|ka|ke|ki|ko|pe|sir ji)\b/gi;
/** The language they last wrote in. Hindi in its own script gets easy Hinglish back. */
export function speaks(mails: Mail[]): Lang {
  const last = mails.findLast((m) => m.dir === "in" && /\p{L}{2}/u.test(m.text));
  if (!last) return "en";
  if (/\p{Script=Devanagari}/u.test(last.text)) return "hi";
  const found = last.text.match(hinglish) ?? [];
  const all = last.text.match(/\p{L}+/gu) ?? [];
  return found.length >= 2 || (found.length === 1 && all.length <= 4) ? "hi" : "en";
}

/** The first few words, chosen by what they said and the mood they said it in. */
const moods: [RegExp, Record<Lang, string[]>][] = [
  [
    /\b(?:already (?:told|said|mailed)|(?:mailed|emailed|messaged|written) (?:me|us) \d|\d+ times|again and again|baar baar|stop (?:mailing|asking|chasing)|how many times|kitni baar|irritat\w*|annoy\w*|harass\w*|i said)\b/i,
    {
      en: [
        "You’re right, and sorry for the extra emails.",
        "Understood, and sorry to come back to this.",
      ],
      hi: [
        "Aap sahi keh rahe hain, baar baar mail ke liye maaf kijiye.",
        "Samajh gaye, phir se poochhne ke liye maaf kijiye.",
      ],
    },
  ],
  [
    /\b(?:busy|back to back|shoots?|meetings?|travell?ing|swamped|event (?:hai|mein)|vyast)\b/i,
    {
      en: ["Thanks for replying in the middle of a busy day.", "Thanks for finding a minute for this."],
      hi: ["Itne busy din mein jawab dene ke liye shukriya.", "Time nikalne ke liye shukriya."],
    },
  ],
  [
    /haha|lol|😂|🤣|😅|not running away|bhaag nahi/i,
    { en: ["Ha, good to know."], hi: ["Haha, theek hai."] },
  ],
];
const openers: Partial<Record<Kind, Record<Lang, string[]>>> = {
  vague: {
    en: ["Thanks for getting back to us.", "Thanks for keeping us posted.", "Noted, thank you."],
    hi: ["Jawab dene ke liye shukriya.", "Theek hai, batane ke liye shukriya.", "Ji, samajh gaye."],
  },
  forgot: {
    en: ["No problem at all, it happens.", "That’s alright."],
    hi: ["Koi baat nahi, ho jata hai.", "Ji, koi baat nahi."],
  },
  agency: {
    en: ["Thanks for being open about where it stands.", "That helps, thank you."],
    hi: ["Saaf batane ke liye shukriya.", "Theek hai, samajh gaye."],
  },
  cash: {
    en: [
      "Thank you for being honest about it. That can’t be easy.",
      "We understand, and thank you for telling us.",
    ],
    hi: ["Khul kar batane ke liye shukriya, hum samajhte hain.", "Hum samajh sakte hain."],
  },
  approval: {
    en: ["Thanks, that helps.", "Understood, thank you."],
    hi: ["Batane ke liye shukriya.", "Ji, samajh gaye."],
  },
  wrong_person: {
    en: ["Thanks for telling us, and sorry to land this on you.", "Understood, thank you."],
    hi: ["Batane ke liye shukriya, aapko beech mein laane ke liye maaf kijiye.", "Ji, samajh gaye."],
  },
  dispute: {
    en: ["Thank you for telling us plainly.", "We hear you."],
    hi: ["Saaf batane ke liye shukriya.", "Hum aapki baat samajh rahe hain."],
  },
  new_work: {
    en: ["That’s lovely to hear.", "Good to know there’s more to do together."],
    hi: ["Ye sunkar achha laga.", "Saath mein aur kaam karna achha rahega."],
  },
  claim: {
    en: ["Thanks for the update.", "Thanks for checking."],
    hi: ["Batane ke liye shukriya.", "Check karne ke liye shukriya."],
  },
  papers: { en: ["Of course.", "Sure, happy to."], hi: ["Ji bilkul.", "Zaroor."] },
};

const ask: Partial<Record<Move, Lines>> = {
  ask_reason: {
    en: [
      (w) =>
        `What is ${w.it} waiting on right now? If it’s something from our side, tell us and we’ll send it today.`,
      (w) =>
        `Is it an approval, a paper or the budget that’s holding ${w.it}? Whatever it is, it’s easier to sort out once we know.`,
      (w) => `Where exactly is ${w.it} stuck? Even an awkward answer helps more than a long wait.`,
    ],
    hi: [
      (w) =>
        `${w.it} abhi kis wajah se ruke hain? Humari taraf se kuch chahiye to bata dijiye, aaj hi bhej denge.`,
      (w) =>
        `${w.it} kahan atke hain, approval mein, kisi paper mein, ya budget ki baat hai? Pata chalega to raasta nikal aayega.`,
      (w) => `Jo bhi wajah ho, khul kar bata dijiye. ${w.it} asal mein kahan ruke hain?`,
    ],
  },
  ask_date: {
    en: [
      (w) => `Which day should we expect ${w.it}? Pick one you’re sure of, even if it’s a little later.`,
      (w) => `Can we put a date next to ${w.it}? Once we have one, we won’t disturb you before it.`,
      (w) => `Would this week work for ${w.it}? If not, which day would?`,
    ],
    hi: [
      (w) => `${w.it} kis din tak ho jayenge? Thodi aage ki date bhi chalegi, bas pakki ho.`,
      (w) => `${w.it} ke liye ek pakki date bata denge? Uske pehle hum aapko pareshan nahi karenge.`,
      (w) => `Kya ${w.it} is hafte ho sakte hain? Agar nahi, to kaun sa din theek rahega?`,
    ],
  },
  remind: {
    en: [
      (w) =>
        `Could you send ${w.it} now, while it’s on your mind? After that, the UTR number is all we need.`,
      (w) => `If you’re tied up, is there someone on your team who could send ${w.it} for you?`,
      (w) => `Can ${w.it} go out today? It should only take a couple of minutes.`,
    ],
    hi: [
      (w) => `Abhi do minute hain to ${w.it} bhej denge? Uske baad bas UTR number bata dijiyega.`,
      (w) => `Agar aap busy hain, to team mein koi aur ${w.it} bhej sakta hai?`,
      (w) => `Kya ${w.it} aaj nikal sakte hain? Bas do minute ka kaam hai.`,
    ],
  },
  ask_who: {
    en: [
      (w) =>
        `Who gives the final yes on ${w.it}, and by when could they do it? Just add them to this email and we’ll take it from there.`,
      (w) =>
        `Could you introduce us to whoever releases payments? We’ll explain ${w.it} ourselves, so you don’t have to.`,
      (w) => `Whose desk is ${w.it} on now? Just a name or an email address is fine.`,
    ],
    hi: [
      (w) =>
        `${w.it} kaun release karte hain, aur kab tak kar payenge? Unhe isi mail mein jod dijiye, aage hum unse baat kar lenge.`,
      (w) =>
        `Payment jo dekhte hain, unse humein jod denge? ${w.it} ki baat hum khud samjha denge, aapko beech mein nahi aana padega.`,
      (w) => `${w.it} abhi kiske paas hain? Bas naam ya email address bata dijiye.`,
    ],
  },
  offer_parts: {
    en: [
      (w) =>
        `Would it be easier to send ${w.it} in two parts? Tell us what is comfortable this week, and a date for the rest.`,
      (w) =>
        `Even a small start would help. What could you manage first towards ${w.it}, and when could the rest follow?`,
      (w) =>
        `Would smaller monthly amounts be easier for ${w.it}? Tell us a number and a day of the month, and we’ll take it to ${w.who}.`,
    ],
    hi: [
      (w) =>
        `${w.it} do hisson mein dena aasaan rahega? Is hafte kitna ho payega aur baaki kis date tak, bas itna bata dijiye.`,
      (w) =>
        `Shuruaat mein thoda bhi theek hai. ${w.it} mein se abhi kitna bhej payenge, aur baaki kab tak?`,
      (w) =>
        `Kya ${w.it} har mahine thoda thoda dena theek rahega? Amount aur din bata dijiye, hum ${w.who} se baat kar lenge.`,
    ],
  },
  settle_dispute: {
    en: [
      (w) =>
        `What didn’t match what you had in mind? Tell us the exact points, so we can sort them out and close ${w.it} fairly.`,
      (w) =>
        `Which part is the problem, and is the rest of ${w.it} fine to release now? We’d like this to feel fair to both sides.`,
    ],
    hi: [
      (w) =>
        `Kaam mein exactly kya theek nahi laga? Points bata dijiye, taaki unhe suljha kar ${w.it} ki baat bhi khatam ho.`,
      (w) =>
        `Dikkat kis hisse mein hai, aur ${w.it} mein se baaki abhi release ho sakta hai? Hum chahte hain baat dono ke liye fair rahe.`,
    ],
  },
  ask_proof: {
    en: [
      (w) =>
        `We can’t see ${w.it} on our side yet. Could you share the UTR number and the date, so we can trace it?`,
      (w) =>
        `${w.it} still hasn’t shown up. Could you check with your bank whether it went through, and send us the UTR number?`,
    ],
    hi: [
      (w) =>
        `${w.it} abhi tak humein bank mein dikhe nahi hain. UTR number aur date bhej denge? Usse hum trace kar lenge.`,
      (w) => `${w.it} ab bhi nahi aaye hain. Ek baar bank se check karke UTR number bhej denge?`,
    ],
  },
  hold_work: {
    en: [
      (w) =>
        `As soon as ${w.it} from the last project is in, ${w.who} will start on the new one. Which day can we expect it?`,
      (w) =>
        `The only thing before the new work is ${w.it}. Could that go out this week, so both can move?`,
    ],
    hi: [
      (w) =>
        `Pichle project se ${w.it} clear hote hi naya kaam shuru ho jayega. Ye kis din tak ho payega?`,
      (w) =>
        `Naye kaam se pehle bas ${w.it} baaki hain. Kya ye is hafte ho sakte hain, taaki dono aage badhein?`,
    ],
  },
  send_papers: {
    en: [
      (w) =>
        `Here you go, ${w.papers} for ${w.it}. Does accounts need anything else, and which day will it be paid?`,
      (w) =>
        `Sharing ${w.papers} again for ${w.it}. Is everything in order now, and which day will it be paid?`,
    ],
    hi: [
      (w) =>
        `Ye rahe ${w.papers}, ${w.it} ke liye. Accounts ko aur kuch chahiye? Nahi to payment kis din tak ho jayegi?`,
      (w) =>
        `${w.papers} phir se bhej rahe hain, ${w.it} ke liye. Ab sab theek hai? Payment kis din tak ho jayegi?`,
    ],
  },
};
/** The day they named has passed. */
const missed: Lines = {
  en: [
    (w) =>
      `We were expecting ${w.it} on ${w.day}, and it hasn’t reached us. If you’ve sent it, could you share the UTR number? If something came up, which day can we count on?`,
    (w) =>
      `${w.day} has passed and we don’t see ${w.it} yet. Did it go out? If yes, the UTR number will help us trace it. If not, which day is realistic?`,
  ],
  hi: [
    (w) =>
      `${w.it} ${w.day} tak aane the, par abhi tak aaye nahi. Bhej diye hain to UTR number bata dijiye. Agar kuch atak gaya hai, to ab kaun si date pakki maanein?`,
  ],
};
/** They named a day. Thank them, repeat it, and stop there. */
const noted: Lines = {
  en: [
    (w) => `Thank you, that helps. We’ve noted ${w.day} for ${w.it} and won’t disturb you before then.`,
    (w) => `Thanks for sorting this out. ${w.day} it is for ${w.it}. You won’t hear from us until then.`,
    (w) =>
      `Thank you for letting us know. We’ll look out for ${w.it} on ${w.day}, nothing else needed till then.`,
  ],
  hi: [
    (w) =>
      `Bahut shukriya. ${w.it} ke liye ${w.day} note kar liya hai, uske pehle hum aapko pareshan nahi karenge.`,
    (w) => `Theek hai, shukriya. ${w.day} ko ${w.it} ka intezaar rahega, tab tak hum mail nahi karenge.`,
    (w) =>
      `Batane ke liye shukriya. ${w.it} ke liye ${w.day} pakka maan rahe hain, tab tak aap aaram se rahiye.`,
  ],
};
const notedPart: Lines = {
  en: [
    (w) =>
      `Thank you, that works. We’ve noted ${w.day} for the first part of ${w.it}, and we can sort out the rest after that.`,
  ],
  hi: [
    (w) =>
      `Shukriya, ye theek rahega. ${w.it} ke pehle hisse ke liye ${w.day} note kar liya hai, baaki ki baat uske baad kar lenge.`,
  ],
};
const trouble: Lines = {
  en: [],
  hi: [
    (w) =>
      `Ye sunkar bura laga. Pehle ghar ka dhyan rakhiye. Kya koi aur hai jo tab tak ${w.it} dekh sake? Nahi to hum kuch samay baad phir poochh lenge.`,
  ],
};

const tidy = (papers: string, lang: Lang) =>
  lang === "en" ? papers : papers.replace(/\bthe\s+/gi, "").replace(/ and /g, " aur ");

/** For what they have only just told us, so nobody is asked again for something they said. */
const heard: Partial<Record<Kind, Partial<Record<Move, Lines>>>> = {
  approval: {
    ask_who: {
      en: [
        (w) =>
          `When could they look at ${w.it}, and which day should we expect it after that? If it saves you the back and forth, just add them to this email.`,
      ],
      hi: [
        (w) =>
          `${w.it} ke liye unse approval kab tak mil jayega? Aasaan ho to unhe isi mail mein jod dijiye, hum khud baat kar lenge.`,
      ],
    },
  },
  wrong_person: {
    ask_who: {
      en: [
        (w) =>
          `Who looks after payments like ${w.it} there now? Just add them to this email and we’ll take it from there, so you don’t have to.`,
      ],
      hi: [
        (w) =>
          `${w.it} jaise payments ab wahan kaun dekhte hain? Unhe isi mail mein jod dijiye, aage hum unse baat kar lenge.`,
      ],
    },
  },
  dispute: {
    settle_dispute: {
      en: [
        (w) =>
          `Is that the main thing, or did something else feel off too? Once we know all of it, we can sort it out properly and close ${w.it} in a way that’s fair to you as well.`,
      ],
      hi: [
        (w) =>
          `Bas yahi baat hai, ya kuch aur bhi theek nahi laga? Poori baat pata chalegi to use sahi se suljha kar ${w.it} ka hisaab bhi aaram se clear kar lenge.`,
      ],
    },
  },
};
/** Somebody who is already talking to us isn't greeted like a stranger. */
const forward: Lines = {
  en: [
    (w) =>
      `Could you pass this to whoever handles payments? ${w.it} was due on ${w.due}, and we’d like to know if it is entered in your system and which date it is set for.`,
    (w) =>
      `Could someone in accounts look at ${w.it}? It was due on ${w.due}, and a yes or no on whether it’s approved would already help.`,
  ],
  hi: [
    (w) =>
      `Ye mail accounts team ko bhej denge? ${w.it} ${w.due} ko due the. Bas itna jaanna hai ki system mein entry ho gayi hai ya nahi, aur payment ki date kya hai.`,
  ],
};

/** The same step in better words, or null when the plain wording should go as it is. */
export function spoken(act: Send, s: Situation): string | null {
  const lang = speaks(s.mails);
  const amount = /₹\s?\d[\d,]*(?:\.\d+)?/.exec(act.message)?.[0];
  if (!amount) return null;
  const job = s.deal.name;
  // Two people already talking about one payment don't spell it out in full each time.
  const talking =
    s.mails.at(-1)?.dir === "in" && s.mails.some((m) => m.dir === "out" && m.text.includes(amount));
  const w: W = {
    it: talking
      ? lang === "en"
        ? `the ${amount}`
        : amount
      : lang === "en"
        ? `${amount} for ${job}`
        : `${job.replace(/^the\s+/i, "")} ke ${amount}`,
    who: s.set.creator,
    papers: tidy(/^(?:Sending|Sharing) (.+?) (?:for|once more)\b/.exec(act.message)?.[1] ?? "", lang),
    due: /\bdue (?:on|since) (\d.+?\d{4})/.exec(act.message)?.[1] ?? "",
    day: (
      /^(?:You had told us|Thank you\. We’ve noted) (.+?) for /.exec(act.message)?.[1] ?? ""
    ).replace(
      // The year only matters when it isn't the one we are in, or the next few weeks.
      act.note ? / \d{4}$/ : /$^/,
      "",
    ),
  };
  const last = s.mails.at(-1);
  const kind = last?.dir === "in" ? last.reading?.kinds[0] : undefined;
  const lines = (move: Move): Lines | null => {
    const usual = ask[move];
    const close = kind && heard[kind]?.[move];
    if (!usual || !close) return usual ?? null;
    return { en: [...close.en, ...usual.en], hi: [...close.hi, ...usual.hi] };
  };
  if (act.exact && act.message.startsWith("This is Collectant"))
    return lang === "hi"
      ? `Ye Collectant hai, ek automated assistant. ${w.who} ne humein ${w.it} ke baare mein likhne ko kaha hai, aur har jawab unhe dikhta hai. Aap chahein to ${w.who} se seedha poochh sakte hain. Sab theek lage to payment ke liye kaun si date sahi rahegi?`
      : null;
  if (act.message.startsWith("Could we keep the two apart") && lang === "hi")
    return `Kya hum dono cheezein alag rakh sakte hain? ${w.it} pehle tay hue kaam ke hain, to pehle wo close kar lete hain. Aapka idea ${w.who} uske baad alag se dekh sakte hain. Payment ke liye kaun si date sahi rahegi?`;
  if (act.message.startsWith("We understand, and") && lang === "hi")
    return `Samajh gaye, aur ${w.who} ko yahan har jawab dikhta hai. Bas ${w.it} kisi nayi cheez par depend nahi karte. Kya pehle wale kaam mein kuch baaki hai? Agar nahi, to kaun si date note kar lein?`;
  if (act.exact && act.message.startsWith("This is about ") && lang === "hi")
    return `Ye ${w.it} ke baare mein hai, jo ${w.who} ne aapke liye kaam kiya tha.${w.papers ? " Invoice aur bank details dobara bhej rahe hain, taaki aap match kar sakein." : ""} Isse mil gaya? Aur payment kis din tak ho jayegi?`;
  // The two quiet questions are already written for this moment, in the language they use.
  if (
    act.exact &&
    /^(?:Can we ask something directly|In case the invoice never|Ek seedha sawaal|Could it be that someone|Kya aapki team mein kisi|Ho sakta hai invoice)/.test(
      act.message,
    )
  )
    return badRewrite(act.message, act, s).length ? null : act.message;
  if (act.exact) return null;
  if (act.message.includes(" will call you about ") || act.message.includes("This is about "))
    return null;
  const set = act.note
    ? act.message.includes(" for the first part of ")
      ? notedPart
      : noted
    : w.day
      ? missed
      : act.message.startsWith("We’re sorry to hear that")
        ? trouble
        : // Passing on the creator's answer or the brand's word needs its own facts, so it stays plain.
          /^(?:Did you and|Could we keep the two|We understand, and|We hear you, and|We’ve already sent|We checked with|Could we keep this|Here is|Here are|Sending this again|Sending the latest|This is what was changed)|feels the work matches/.test(
              act.message,
            ) ||
            (act.move === "send_papers" && !w.papers)
          ? null
          : act.move === "contact_finance"
            ? last?.dir === "in" && w.due
              ? forward
              : null
            : lines(act.move);
  if (!set) return null;

  const before = s.mails.filter((m) => m.dir === "out").map((m) => m.text);
  const greet = () => {
    if (last?.dir !== "in" || act.note || set === missed || set === trouble) return "";
    const mood = moods.find(([is]) => is.test(last.text))?.[1];
    const choices = [...(mood?.[lang] ?? []), ...((kind && openers[kind]?.[lang]) || [])];
    // Nobody thanks somebody in the same words twice.
    const pick = choices.find((line) => !before.some((t) => t.startsWith(line)));
    return pick ? pick + " " : "";
  };
  const open = greet();
  for (const line of set[lang]) {
    // A job's name can start a sentence, so every sentence gets its capital here.
    const text = (open + line(w)).replace(/(^|[.?!] )(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
    if (!badRewrite(text, act, s).length) return text;
  }
  return null;
}
