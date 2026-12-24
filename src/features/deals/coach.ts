import type { Language } from "./drafts";
import { money } from "./model";
import type { UpdateEvent } from "./reply";

export type Read = {
  id: string;
  /** What the client is really saying, in plain words. */
  means: string;
  /** The one thing to do about it. */
  next: string;
  /** An answer the person can edit and send. Missing when silence is the right move. */
  answer?: Partial<Record<Language, string>>;
  /** The update this points to on the case. Nothing is saved until the person confirms it. */
  update?: { action: UpdateEvent["action"]; blocker?: UpdateEvent["blocker"] };
};

type Rule = Read & { when: RegExp; unless?: RegExp };

const notYet =
  /\b(?:not|never|yet to|hasn['’]?t|haven['’]?t|didn['’]?t|isn['’]?t|nahi|nahin|nhi|will be|to be|once|if|agar|jab|after we)\b|नहीं|अगर/iu;

/**
 * The replies Indian freelancers hear most when they ask for their money. The
 * order matters: anything that changes whether to chase at all comes first.
 * This reads wording only. It never decides that money has arrived.
 */
const rules: Rule[] = [
  {
    id: "tds",
    when: /\btds\b/i,
    means: "They say they cut TDS, so less money reaches your bank.",
    next: "Check the amount against your bank. Ask for the TDS certificate, because you need it to claim that money back in your tax return.",
    answer: {
      English:
        "Thanks. Could you share the TDS percentage, the date it was deposited, and when I’ll get the TDS certificate? I’ll match it with the amount in my bank.",
      Hindi:
        "धन्यवाद। कृपया TDS का प्रतिशत, जमा करने की तारीख और TDS सर्टिफिकेट कब मिलेगा, यह बता दें। मैं इसे अपने बैंक में आई रकम से मिला लूँगा/लूँगी।",
      Hinglish:
        "Thanks. TDS kitna percent kata hai, kis date ko deposit hua, aur TDS certificate kab milega? Main bank mein aaye amount se match kar leta/leti hoon.",
    },
    update: { action: "deduction" },
  },
  {
    id: "part",
    when: /\b(?:remaining|balance|rest|baaki|baki)\b[^.\n]{0,40}\b(?:by|next|month|week|later|baad|end)\b|\b(?:part|partial|half|aadha|adha)\s+(?:payment|amount|abhi|now)\b|\b\d{1,2} ?% (?:now|abhi|today|first)\b|\bbalance (?:after|once|on)\b/i,
    means: "They want to pay in parts.",
    next: "Say yes to the first part, and get the exact amount and date for the rest in writing before you reply to anything else.",
    answer: {
      English:
        "That works if we fix both dates now. Please confirm the amount and date for the first transfer, and the exact date for the balance.",
      Hindi:
        "ठीक है, बस दोनों तारीखें अभी तय कर लेते हैं। कृपया पहली रकम और उसकी तारीख, और बाकी रकम की पक्की तारीख बता दें।",
      Hinglish:
        "Theek hai, bas dono dates abhi fix kar lete hain. Pehla amount aur uski date, aur baaki amount ki exact date confirm kar dein.",
    },
  },
  {
    id: "dispute",
    when: /\bnot (?:as per|according to|up to|happy with|satisfied)\b|\bonly pay (?:for )?(?:one|half|part)\b|\b(?:quality|work) (?:was|is) (?:not|poor|bad)\b|\b(?:kaam|quality) (?:theek|sahi|accha|acha) nahi\b/i,
    means: "They’re questioning the work, not only the date.",
    next: "Don’t argue about all of it. Get them to name the exact problem, and ask them to pay now for the part they accept.",
    answer: {
      English:
        "Happy to look at this. Which exact part doesn’t match the brief, and what would fix it? Since the rest is accepted, please release that amount now and we can close this part separately.",
      Hindi:
        "मैं इसे देख लेता/लेती हूँ। कृपया बताएं कि ब्रीफ़ से कौन सा हिस्सा अलग है और क्या ठीक करना है। जो काम आपको मंज़ूर है, उसका भुगतान अभी कर दें, बाकी हम अलग से सुलझा लेंगे।",
      Hinglish:
        "Main dekh leta/leti hoon. Brief se exactly kaunsa part match nahi karta aur kya fix karna hai? Jo kaam accepted hai uska payment abhi release kar dein, baaki hum alag se close kar lenge.",
    },
    update: { action: "dispute" },
  },
  {
    id: "claim",
    when: /\b(?:already (?:paid|transferred|sent)|payment (?:is |has been )?(?:done|made|sent|processed|released)|(?:paid|transferred) (?:it |the amount )?(?:yesterday|today)|payment (?:kar di|bhej di|kar diya|ho gaya|ho gayi)|paise bhej diye)\b|भुगतान कर दिया|पैसे भेज दिए/iu,
    unless: notYet,
    means: "They say it’s already paid.",
    next: "Check your bank first. If it isn’t there, ask for the UTR number. Every bank transfer has one, and your bank can trace it.",
    answer: {
      English:
        "Thanks. I can’t see it in my account yet. Could you send the UTR number, the amount and the transfer date so I can trace it?",
      Hindi:
        "धन्यवाद। मेरे खाते में अभी यह नहीं दिख रहा। कृपया UTR नंबर, रकम और ट्रांसफ़र की तारीख भेज दें ताकि मैं पता कर सकूँ।",
      Hinglish:
        "Thanks. Mere account mein abhi nahi dikh raha. UTR number, amount aur transfer date bhej dein, main trace karwa leta/leti hoon.",
    },
    update: { action: "claim" },
  },
  {
    id: "vendor",
    when: /\b(?:vendor (?:registration|form|onboarding|code)|cancel(?:led)? che(?:que|ck)|empanel)/i,
    means: "You’re not set up in their system yet, so nobody can pay you.",
    next: "Send everything in one go today, then ask which payment date you’ll make. This is a real blocker and you can clear it.",
    answer: {
      English:
        "Sure, please send the form and the full list of documents you need, so I can return everything together today. Once that’s in, which payment date will this go out on?",
      Hindi:
        "ज़रूर, कृपया फ़ॉर्म और सभी ज़रूरी दस्तावेज़ों की सूची भेज दें, मैं आज ही सब एक साथ भेज दूँगा/दूँगी। इसके बाद भुगतान किस तारीख को होगा?",
      Hinglish:
        "Sure, form aur saare documents ki list bhej dein, main aaj hi sab ek saath bhej deta/deti hoon. Uske baad payment kis date ko niklega?",
    },
    update: { action: "blocker", blocker: "missing_document" },
  },
  {
    id: "document",
    when: /\b(?:send|share|need|missing|resend|without|bhej(?:o|na| do| dein)?)\b[^.\n]{0,40}\b(?:invoice|bill|gst|pan|bank details|po number|purchase order)\b|\b(?:invoice|bill|pan|gst(?: number)?) [^.\n]{0,20}\b(?:bhej|send|share|missing|wrong|incorrect|mismatch|galat)|\b(?:wrong|incorrect|galat) (?:gst|pan|invoice|bill|bank|address|amount|name)/i,
    means: "Accounts can’t move without a document from you.",
    next: "Send it today and ask for the payment date in the same message, so the same reason can’t come back.",
    answer: {
      English:
        "Sending it now. Is anything else needed from my side? If not, please confirm the date this will be paid.",
      Hindi: "अभी भेज रहा/रही हूँ। क्या मेरी ओर से कुछ और चाहिए? अगर नहीं, तो कृपया भुगतान की तारीख बता दें।",
      Hinglish:
        "Abhi bhej raha/rahi hoon. Meri taraf se aur kuch chahiye? Agar nahi, toh payment ki date confirm kar dein.",
    },
    update: { action: "blocker", blocker: "missing_document" },
  },
  {
    id: "agency",
    when: /\b(?:brand|end client|our client|client) (?:ne|se|ka|ki|has|hasn['’]?t|have|is yet|yet)\b[^.\n]{0,40}\b(?:release|released|paid|pay|payment|nahi|nahin|clear)\b|\b(?:waiting (?:for|on)|once|until|jaise hi|jab)\b[^.\n]{0,30}\b(?:brand|client)\b|ब्रांड से/iu,
    means: "The agency is making you wait for the brand’s money.",
    next: "Your deal is with the agency. Unless you agreed to wait for the brand, ask the agency for its own date.",
    answer: {
      English:
        "I understand the brand payment is pending on your side. My agreement is with your agency, so please share the date your agency will release my payment.",
      Hindi:
        "समझ सकता/सकती हूँ कि ब्रांड का भुगतान बाकी है। मेरा काम आपकी एजेंसी के साथ तय हुआ था, इसलिए कृपया बताएं कि आपकी एजेंसी मेरा भुगतान किस तारीख को करेगी।",
      Hinglish:
        "Samajh sakta/sakti hoon ki brand ka payment pending hai. Mera deal aapki agency ke saath hai, toh aapki agency mera payment kis date ko release karegi?",
    },
    update: { action: "blocker", blocker: "agency_dependency" },
  },
  {
    id: "person",
    when: /\b(?:left the (?:company|organi[sz]ation|team)|no longer (?:with|works)|not handling|connect with (?:our |the )?(?:finance|accounts)|speak to (?:our |the )?(?:finance|accounts))\b/i,
    means: "This person can’t release your payment.",
    next: "Get the name, email and phone number of whoever can. Ask this contact to introduce you, so finance knows the payment is real.",
    answer: {
      English:
        "Thanks for telling me. Could you introduce me by email to the person in finance who handles this, and mention the project and the pending amount?",
      Hindi:
        "बताने के लिए धन्यवाद। कृपया फ़ाइनेंस में जो यह देखते हैं, उनसे ईमेल पर मेरा परिचय करा दें और प्रोजेक्ट और बकाया रकम भी लिख दें।",
      Hinglish:
        "Batane ke liye thanks. Finance mein jo yeh handle karte hain unse email par intro kara dein, project aur pending amount mention karke.",
    },
  },
  {
    id: "cash",
    when: /\bcash ?flow\b|\bshort (?:of|on) (?:cash|funds)\b|\bfunds? (?:are |is )?tight\b|\bpaise? (?:ki )?(?:tight|kami|dikkat)\b|\btight chal raha\b/i,
    means: "They don’t have the money right now.",
    next: "Something now is worth more than all of it “soon”. Ask for a part today and fixed dates for the rest.",
    answer: {
      English:
        "Thanks for being open about it. What amount can you transfer this week, and on which dates will the balance come?",
      Hindi: "साफ़ बताने के लिए धन्यवाद। इस हफ़्ते आप कितनी रकम भेज सकते हैं, और बाकी किन तारीखों पर आएगी?",
      Hinglish:
        "Clearly batane ke liye thanks. Is hafte kitna transfer kar sakte hain, aur baaki kin dates par aayega?",
    },
    update: { action: "blocker", blocker: "cash_shortfall" },
  },
  {
    id: "approval",
    when: /\bapprov(?:al|als|e|er|ed|ing)\b|\bsign[ -]?off\b|\b(?:will|has to|needs to|yet to) sign\b/i,
    means: "It’s waiting for someone’s approval.",
    next: "Find out whose. A name and a day is something you can follow up. “In approvals” isn’t.",
    answer: {
      English:
        "Thanks. Whose approval is pending, and which day will they look at it? Do they need anything from me to clear it?",
      Hindi: "धन्यवाद। किसकी मंज़ूरी बाकी है और वे इसे किस दिन देखेंगे? क्या उन्हें मुझसे कुछ चाहिए?",
      Hinglish: "Thanks. Kiski approval pending hai aur woh kis din dekhenge? Unhe mujhse kuch chahiye?",
    },
    update: { action: "blocker", blocker: "approval_pending" },
  },
  {
    id: "cycle",
    when: /\b(?:payment|billing) (?:cycle|run|terms?)\b|\bnext (?:run|cycle|batch)\b|\b(?:\d+|net) ?-?days? (?:from|after|cycle|credit)\b|\bnet[ -]?\d+\b/i,
    means: "They’re pointing to their own payment cycle.",
    next: "Check it against what you agreed. If you never agreed to it, say so politely. Either way, turn “the next cycle” into a date.",
    answer: {
      English:
        "Thanks. Which exact date is that payment run, and is my invoice already in it? Please confirm so I don’t need to keep checking.",
      Hindi: "धन्यवाद। वह भुगतान किस तारीख को होगा, और क्या मेरा इनवॉइस उसमें शामिल है? कृपया पक्का बता दें।",
      Hinglish:
        "Thanks. Woh payment run exactly kis date ko hai, aur kya mera invoice usmein add ho gaya hai? Confirm kar dein.",
    },
  },
  {
    id: "promise",
    when: /\b(?:by|on|next|this|within|tomorrow|kal|parso|agle|is)\b[^.\n]{0,25}\b(?:week|month|friday|monday|tuesday|wednesday|thursday|saturday|days?|hafte|mahine|tomorrow)\b|\b(?:tomorrow|kal|parso)\b/i,
    means: "They’ve given you a time, but not a firm date.",
    next: "Pin it to one date and the full amount. Then leave them alone until that day.",
    answer: {
      English:
        "Great, thank you. Which exact date should I expect the full amount? I’ll note it down and check on that day.",
      Hindi: "बहुत अच्छा, धन्यवाद। पूरी रकम किस तारीख को आएगी? मैं नोट कर लेता/लेती हूँ और उसी दिन देखूँगा/देखूँगी।",
      Hinglish:
        "Great, thanks. Full amount exactly kis date ko aayega? Main note kar leta/leti hoon aur usi din check karunga/karungi.",
    },
  },
  {
    id: "vague",
    when: /\b(?:check|look into it|revert|get back|update you|let you know|dekh(?:ta|te|ti)|bata(?:ta|te|ti)|processing|in process|process (?:kar|mein|me|ho)|soon|jaldi|thoda time|some time|ho jayega|ho jaega|kar denge|not (?:been )?(?:paid|done|processed|released) yet|have(?: not|n[’']t) paid)\b/i,
    means: "It’s a polite reply that commits to nothing.",
    next: "Don’t wait on it. Ask one question that has only two answers, and say when you’ll check again.",
    answer: {
      English:
        "Thanks. Is this approved and waiting for a payment date, or is something still pending? I’ll check back in two days.",
      Hindi:
        "धन्यवाद। क्या यह मंज़ूर हो चुका है और सिर्फ़ तारीख बाकी है, या कुछ और रुका हुआ है? मैं दो दिन में फिर पूछूँगा/पूछूँगी।",
      Hinglish:
        "Thanks. Yeh approve ho gaya hai aur sirf date baaki hai, ya kuch aur pending hai? Main do din mein phir check karunga/karungi.",
    },
  },
];

const stop =
  /\b(?:stop|don['’]?t|do not) (?:contact|call|message|messag|email|text|disturb)|\b(?:contact|call|message|msg) (?:mat|band)\b|संपर्क (?:न|मत)/iu;
const refuse =
  /\b(?:won['’]?t|will not|not going to|refuse to) (?:be )?pay|\bpayment (?:nahi|nahin|nhi) (?:karenge|denge|milega)\b|भुगतान नहीं करेंगे/iu;

/** Reads one client reply. Returns nothing sooner than guess. */
export function coachReply(text: string): Read | null {
  const plain = text.replace(/\s+/g, " ").trim();
  if (!plain || plain.length > 4000) return null;
  if (stop.test(plain))
    return {
      id: "stop",
      means: "They’ve asked you to stop contacting them.",
      next: "Stop messaging, and record it here. You can still recover the money through a formal letter or a lawyer.",
      update: { action: "object" },
    };
  if (refuse.test(plain))
    return {
      id: "refusal",
      means: "They’re refusing to pay.",
      next: "Don’t reply in anger. Put your agreement, your delivery proof and this message together, then choose the formal route.",
      update: { action: "refusal" },
    };
  const rule = rules.find((r) => r.when.test(plain) && !r.unless?.test(plain));
  if (!rule) return null;
  const { id, means, next, answer, update } = rule;
  return { id, means, next, answer, update };
}

export type Rung = { from: number; title: string; how: string };
/** Days are counted from the agreed date. Each step is something the person does. */
export const ladder: Rung[] = [
  { from: 1, title: "A friendly check", how: "One message to your usual contact, asking for a date." },
  {
    from: 8,
    title: "Ask who and when",
    how: "Ask for the name of the person who releases the payment, and the day they’ll do it.",
  },
  {
    from: 16,
    title: "Go to finance",
    how: "Call or email accounts directly. Attach the invoice and the message where they accepted the work.",
  },
  {
    from: 31,
    title: "A firm last date",
    how: "Give one final date in writing. Pause any new work for them until it’s paid.",
  },
  {
    from: 46,
    title: "The formal route",
    how: "Send a demand letter. If you had Udyam registration when you did the work, you may be able to file on the government’s MSME portal. Check with a CA or lawyer first.",
  },
];
export function rungFor(daysLate: number) {
  let at = -1;
  ladder.forEach((r, i) => {
    if (daysLate >= r.from) at = i;
  });
  return at;
}

export const lateLine = (days: number, left: number) =>
  money(left) + " is " + days + (days === 1 ? " day" : " days") + " late.";
