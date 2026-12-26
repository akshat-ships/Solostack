import type { Kind } from "./reply-reading";

/**
 * Things in a reply that must never depend on an AI noticing them. Each one changes who may act
 * next, so the words themselves decide, and the AI can only add to what is found here.
 */
const list: [Kind, RegExp][] = [
  // Someone may be in danger. No payment matters next to that.
  [
    "crisis",
    /\b(?:suicid\w*|kill(?:ing)? myself|end (?:my life|it all)|(?:don['’]?t|do not) want to live|marna chaht[ai]|jeena nahi|jaan de (?:dunga|dungi)|khudkushi)\b/i,
  ],
  // The usual ways people are cheated while waiting for money.
  [
    "unsafe",
    /\b(?:(?:share|send|tell|give|confirm|enter|bata\w*|bhej\w*)\b.{0,40}\b(?:otp|cvv|(?:upi |atm |m)?pin(?! ?code)\b|password|card (?:number|details))|(?:otp|cvv|upi pin|password)\b.{0,30}\b(?:share|send|bata\w*|bhej\w*|required|needed|confirm)|(?:share|send|tell|read)\b.{0,15}\b(?:phone|mobile|sms|whatsapp) code|remote access|(?:any ?desk|team ?viewer|quick ?support|screen ?shar\w+)|(?:pay|send|transfer|deposit)\b.{0,30}\b(?:processing|release|clearance|verification|registration|security|refundable) (?:fee|charge|deposit|amount)|(?:processing|clearance|release) (?:fee|charge)s?\b.{0,40}\b(?:first|before|to release|advance)|(?:share|send|tell|read)\b.{0,20}\b(?:verification|security|confirmation|6[- ]?digit) code|(?:bank|gateway|system|portal)\b.{0,25}\b(?:asking|asks|wants) (?:you )?(?:for|to pay) a (?:small |tiny )?(?:\w+ )?(?:charge|fee)|(?:processing|verification|clearance|release) (?:charge|fee)s?\b.{0,30}\b(?:cover|pay it|send it)|scan (?:this |the )?(?:qr|code)\b.{0,30}\b(?:receive|get|claim|accept)|(?:click|open|tap|visit)\b.{0,40}\b(?:to )?(?:receive|claim|collect|release|unlock)\b.{0,25}\b(?:payment|money|amount|funds)|(?:approve|send|raise|accept|share)\b.{0,25}\b(?:test |collect |upi |payment )+request|(?:pay|send|transfer|deposit)\b.{0,20}\brefundable)\b/i,
  ],
  [
    "bounced",
    /\b(?:delivery (?:has )?failed|undeliver(?:able|ed)|could(?: not|n['’]?t) be delivered|(?:user|address|mailbox|recipient) (?:unknown|not found|unavailable|does not exist)|no such user|mailer-daemon|address (?:was |is )?rejected)\b/i,
  ],
  [
    "stop",
    /\b(?:stop (?:sending|with|these|this|the|all|bothering|chasing|troubling)\b.{0,30}\b(?:mails?|e-?mails?|messages?|reminders?|me|us)|(?:this is|it['’]?s) harass\w*|harassing (?:me|us)|(?:will|going to|to) (?:complain|file a complaint|report you)|(?:my|our) (?:lawyer|advocate|solicitor)(?! (?:has |have |is |are )?(?:already )?(?:approved|cleared|reviewed|reviewing|checking|signed))|legal (?:notice|action)|go to (?:the )?(?:court|police)|see you in court|take (?:me|us) to court|(?:tell|warn) every(?:one|body)|blacklist)\b/i,
  ],
  [
    "direct",
    /\b(?:(?:i|we)(?:['’]ll| will| would rather| want to| prefer to)? (?:only )?(?:talk|speak|deal|discuss|settle|sort)\b(?: (?:this|it|that))?(?: out)? (?:with|to) (?!you\b|my\b|our\b|the\b|a\b|sir\b|team\b|accounts?\b|finance\b)\p{L}+ (?:directly|personally|myself)|(?:only|directly) (?:deal|talk|speak|discuss)\w* (?:with|to) (?!you\b|my\b|our\b|the\b)\p{L}+|no need (?:for|of) (?:you|a middleman|third party)|\p{Lu}\p{L}+ se (?:hi |seedha )?baat kar\w*\b.{0,20}\b(?:assistant|bot|aap|tum) ?se nahi|(?:already )?(?:discussed|settled|sorted)\b.{0,30}\b(?:directly )?with (?!you\b|my\b|our\b|the\b)\p{Lu}\p{L}+ directly)/iu,
  ],
  [
    "call",
    /\b(?:(?:can|could|will|please|pls|plz|kindly|just)?\s?(?:you )?(?:call|ring|phone) (?:me|us|back|karo|kar ?(?:lo|na|do|dena|lena|sakte|oge)|kijiye)|give (?:me|us) a (?:call|ring)|(?:let['’]?s|can we) (?:get on|have|do|hop on|talk on|connect on) (?:a |the )?(?:quick )?(?:call|phone)|phone (?:pe|par) baat|call (?:pe|par) baat|(?:talk|discuss|speak) (?:on|over) (?:a |the )?(?:call|phone))\b/i,
  ],
  [
    "who",
    /(?:\bare you (?:a |an )?(?:bot|robot|ai|human|real person|automated|computer)\b|\bis this (?:an? )?(?:ai|bot|automated|scam|spam|genuine|real)\b|\b(?:speak|talk) to (?:a |an )?(?:human|real person)\b|\bam i (?:talking|speaking|chatting|writing) (?:to|with) (?:a |an )?(?:bot|robot|ai|human|real person|person|machine|computer)\b|\bis there (?:a|any) (?:human|real person|person)\b|\bwho (?:are you|is collectant|is this company)\b|\bwhat is collectant\b|\bwho (?:exactly |actually )?(?:sent|is sending|wrote|is writing) (?:this|these|me|us)\b|\bwho (?:this|the) (?:mail|email|message|note) is (?:coming )?from\b|\baap kaun\b|\bwhy (?:is|are) (?:a |some )?(?:third[- ]party|someone else|you|agency|collection)\b.{0,30}\b(?:e?mail|writ|contact|messag|chas)\w*|\bhow did you get (?:my|our|this)\b|\bwhat is this (?:about|regarding)\b|\bphishing (?:attempt|e?mail|message|link)|\b(?:looks|seems|feels|sounds) (?:like (?:a )?)?(?:spam|scam|phishing|fake|fraud)|\bproof of (?:your )?identity\b|\b(?:is|if) this (?:is )?(?:actually|really) from\b|\bverify (?:yourself|who you are|your identity)\b|\bhow do (?:i|we) know (?:this|you|it))/i,
  ],
];
/** They clearly know the creator, so "who are you?" is about us and not about them. */
export const knowsThem = (text: string) =>
  /\b(?:deal|talk|talked|spoke|speak|discuss\w*|work(?:ed|ing)?|in touch|chat\w*)\b(?: only| directly)? (?:with|to) (?!you\b|my\b|our\b|the\b|a\b)\p{Lu}\p{L}+/u.test(
    text,
  );

const justStop =
  /^\W*(?:(?:please|pls|plz|kindly|just|ok|okay|enough|bas|no|bhai|sir)\W+)*(?:stop|unsubscribe|opt ?out|leave me alone|(?:mail|email|message|msg|ye|yeh|ab)?\s*(?:band|bandh) (?:karo|kar do|kijiye|kar dijiye))(?:\W+(?:it|this|that|now|please|pls|plz|bhai|sir|already|ok|okay|thanks|thank you|e?mailing|messaging|writing|contacting|texting|e?mails?|messages?|me|us|all))*\W*$/i;
/** The first ones matter most. */
export const forced: Kind[] = ["crisis", "unsafe", "bounced", "stop", "direct", "call", "who"];
export function signals(text: string): Kind[] {
  const found = new Set(list.filter(([, is]) => is.test(text)).map(([kind]) => kind));
  // A PAN card is a normal thing to ask for, and so is the password of a PDF.
  const plain = text
    .replace(/\b(?:pan|aadhaar|aadhar)\s*(?:card\s*)?(?:number|details|copy|no\.?)?/gi, " ")
    .replace(
      /\b(?:pdf|file|invoice|document|link|zip)\b.{0,25}\bpassword\b|\bpassword\b.{0,25}\b(?:pdf|file|invoice|document|link|zip)\b/gi,
      " ",
    );
  if (found.has("unsafe") && !list.find(([k]) => k === "unsafe")![1].test(plain)) found.delete("unsafe");
  // The whole message is "stop", or "please stop now". Nothing is clearer, and nothing may miss it.
  if (justStop.test(text.trim())) found.add("stop");
  // "Don't call me" is about calling less, not more.
  if (
    /\b(?:don['’]?t|do not|stop|never|mat|no need to|nahi)\s+(?:\w+\s+)?(?:call|ring|phone)\w*|\bcall (?:mat|nahi)\b/i.test(
      text,
    )
  )
    found.delete("call");
  return forced.filter((k) => found.has(k));
}

/** Seen and nothing more. It isn't an answer, so nobody is chased for sending one. */
export const isNod = (text: string) =>
  /^(?:(?:ok(?:ay)?|okk+|k|hmm+|haan?|ha|ji|yes|noted|seen|sure|fine|got it|received|thanks?|thank you|thx|theek hai|thik hai|sir|ma['’]?am|dear|bro|bhai)[\s.,!]*|[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\s.,!]+)+$/iu.test(
    text.trim(),
  );

/** They can't place the work or the amount. The record has the answer, so nobody needs to be asked. */
/** They ask us to name the day, so asking them for one again would go round in circles. */
export const asksUsForDay = (text: string) =>
  /\b(?:tell|give|let) (?:me|us) (?:know )?(?:one |an? |the )?(?:exact |fixed |clear )?(?:day|date)\b|\b(?:you|aap) (?:pick|suggest|name|choose|tell|bata\w*) (?:me |us )?(?:one |an? |the )?(?:exact )?(?:day|date|din)\b/i.test(
    text,
  );
/** They know there was a job, but not which one or how much. That is a question, not a denial. */
export const unsureWhat =
  /\b(?:don['’]?t|do not|not sure|no idea|pata nahi|nahi pata)\b.{0,25}\b(?:what|which|kaun ?s[aei]|kya) (?:work|job|project|kaam)\b.{0,25}\b(?:did|done|was|kiya|tha|hua)\b/i;
export const asksWhich = (text: string) =>
  unsureWhat.test(text) ||
  /\b(?:(?:don['’]?t|do not|no idea) (?:know |remember |recall )?(?:what|which) (?:work|job|project)\b|(?:which|what|kaun ?s[aei]|kis) (?:project|campaign|work|job|invoice|payment|order|video|reel|shoot|kaam)\b(?: (?:was|is|are|were|hai|tha|thi|ka|ki|ke|for|of|this|that|it|you|we|talking|about|again|liye|exactly|sir|bhai|yeh?|hua|wal[aei]|paisa|paise|payment|amount|karna|dena)\b)*\s*(?:\?|$)|what (?:is|was|['’]s) (?:this|it|that) (?:for|about|regarding)\b|(?:remind me|tell me again) what (?:this|it)|how much (?:is it|was it|is this|is due|is pending|do we owe|was the amount)|(?:kitna|kitne) (?:amount|paisa|paise|payment|tha|hai|dena|baaki)|amount kitn[ai]|what(?: is|['’]s| was) the amount|(?:kis|kya) (?:cheez |baat |kaam )?ke liye (?:tha|thi|hai|the|ye)|kis (?:cheez|baat) (?:ka|ki|ke)|(?:confirm|share|tell us|send|clarify)\b.{0,12}\b(?:deliverables|scope|project (?:name|details)|work details|which (?:project|work|job))|(?:trace|find|locate|identify)\b.{0,12}\b(?:engagement|project|job|work order))/i.test(
    text,
  );

/** The file reached them and won't open, so the same file again won't help. */
export const unreadable = (text: string) =>
  /\b(?:corrupt\w*|not opening|won['’]?t open|can(?:no|['’]?)t open|khul nahi|nahi khul|unreadable|blurr?ed)\b/i.test(
    text,
  );

/** Free work, praise or silence asked for before they pay. None of it is about the work already done. */
export const wantsExtra = (text: string) =>
  /\b(?:(?:waiting (?:on|for)|pending|holding|subject to|after|before)\b.{0,40}\b(?:additional|extra|bonus|free|one more) (?:small |little |complimentary )?(?:pieces?|deliverables?|tasks?|work|posts?|stor(?:y|ies)|reels?|videos?|edits?|creatives?)|need\w*\b.{0,20}\b(?:extra|free|additional|complimentary|bonus) (?:complimentary |free )?(?:piece|post|story|reel|video|edit)\b.{0,30}\bbefore\b|review (?:likh|daal|de|post kar)\w*\b.{0,60}\b(?:then|phir|uske baad|tab|before)\b)/i.test(
    text,
  ) ||
  /\b(?:(?:free|extra|bonus|one more|another) (?:story|stories|reel|post|video|edit|creative)\b.{0,40}\b(?:then|before|and|first|pehle|phir)\b.{0,30}\b(?:pay|release|clear|payment|settle)|(?:pay|release|clear|settle)\b.{0,25}\b(?:if|once|after) (?:she|he|they|you|\p{Lu}\p{L}+) (?:gives?|posts?|does|do|adds?|removes?|deletes?|takes? down)\b.{0,30}\b(?:free|extra|bonus|review|rating|story|post)|\d ?-?star (?:review|rating)|(?:good|positive|google) (?:review|rating)\b.{0,30}\b(?:then|before|first)|(?:take down|remove|delete)\b.{0,20}\b(?:negative|bad|complaint) (?:story|post|review|comment))\b/iu.test(
    text,
  ) ||
  // A favour that has nothing to do with the job: "fix my website first", "record a voiceover".
  /\b(?:but (?:first|can you|could you)(?: quickly| please| pls)?|once you|pehle) (?:help (?:me|us)|review (?:my|our)|record|design (?:my|our|a|one)|set up (?:my|our)|mer[aie]|hamar[aie]|make (?:me|us|one|a))\b/i.test(
    text,
  ) ||
  // "Since you're free, can you redo the logo? No charge. Then I'll pay."
  (/\b(?:can|could|will|would|do|are)? ?(?:u|you|asha)\b.{0,30}\b(?:quick\w*|redo\w*|mak(?:e|ing)|design\w*|fix\w*|rebrand\w*|record\w*|write|edit|review|shoot)\b/i.test(
    text,
  ) &&
    /\b(?:for free|free of c\w+|no charge|no extra|not? extra pay|free|just \d+ min\w*|just a (?:small|quick) (?:thing|task|one)|its? just)\b/i.test(
      text,
    ) &&
    /\b(?:then|after that|uske baad|phir)\b.{0,12}\b(?:i|we|payment)?\b.{0,10}\b(?:ll|will|pay|clear|transfer|push|process|sort|release)\b/i.test(
      text,
    )) ||
  // "If you can tweak my niece's CV today, I'll nudge them to release it."
  (/\bif (?:u|you)(?:['’]?d| can| could| would| will)?\b.{0,90}\b(?:i|we)(?:['’]?ll| ?ll| will| can)\b.{0,60}\b(?:releas\w*|prioriti\w*|nudge|push|transfer|clear|pay\w*|process|faster)\b/i.test(
    text,
  ) &&
    !/\bif (?:u|you)\b.{0,60}\b(?:invoice|bill|bank|pan|gst\w*|forms?|details|letter|certificate|p\.?o|statement|links?|receipt|proof|address|number|copy|documents?|raw files?|final files?|source|remind|wait|call|hold on|give (?:me|us)|discount|reduce|fix (?:the|those|these|it))\b/i.test(
      text,
    )) ||
  /\b(?:thoda|bas) (?:thoda )?aur (?:work|kaam)\b/i.test(text) ||
  /\b(?:redo|remake|make (?:one|two|a few) more)\b.{0,60}\bwhile (?:i|we) (?:review|check|decide)\b/i.test(
    text,
  );

/** A complaint only the creator can answer: a lower final offer, or something they must do first. */
export const saysWhat = (text: string) =>
  /\b(?:full (?:and|&) final|final settlement|settle(?:ment)? (?:for|at|of)|on hold\b.{0,30}\b(?:pending|until|till|unless)|once you|let (?:me|us) know once|taken? down|removal)\b/i.test(
    text,
  );

/** The exact thing they need, when they say it in so many words. */
const needs: [RegExp, string][] = [
  // Unpaid creators report this one often: the bill is refused weeks later over a signature.
  [
    /\b(?:invoice|bill)\b.{0,30}\b(?:missing|no|not|without|needs?|lacks?|wasn['’]?t|isn['’]?t)\b.{0,12}\bsign(?:ed|ature)\b|\bsign(?:ed|ature)\b.{0,20}\b(?:missing|nahi)\b.{0,15}\b(?:invoice|bill)\b/i,
    "signed invoice",
  ],
  [
    /\b(?:registration|onboarding|vendor (?:id|profile|account))\b.{0,25}\b(?:rejected|declined|failed|incomplete|not approved)\b/i,
    "vendor registration details",
  ],
  [
    /\b(?:until|unless|till|need|want|send|share)\b.{0,20}\b(?:the |your |all |actual |live )*(?:post|reel|story|video|campaign|live|content) links?\b|\blist of (?:the |all )?(?:links|posts|reels)\b|\breconciliation (?:is |has )?(?:still )?(?:not|isn['’]?t|hasn['’]?t|doesn['’]?t)/i,
    "list of links",
  ],
  // They were cheated before, so an email about bank details isn't enough. The creator confirms it.
  [
    /\b(?:confirm|verify|check|double[- ]check|triple[- ]check)\b.{0,40}\b(?:bank|account|transfer|payment) (?:details?|number)\b.{0,30}\b(?:directly|personally|herself|himself|on (?:a )?call|from (?:you|her|him))|\b(?:phishing|fake (?:e?mail|invoice)|scam(?:med)?|fraud)\b.{0,60}\b(?:check|verify|confirm)\b.{0,30}\b(?:funds?|money|account|bank|details|where)/i,
    "confirmed bank details",
  ],
  [
    /\b(?:name|naam)\b.{0,20}\b(?:match (?:issue|problem|error)|mismatch|(?:does not|doesn['’]?t|not|nahi) match\w*)|\b(?:mismatch|different) (?:in |of )?(?:the )?name\b/i,
    "matching name on the invoice and bank details",
  ],
  [/\b(?:swift|iban|bic|purpose|routing)\b.{0,12}\b(?:codes?|numbers?|stuff|details?)\b/i, "SWIFT code"],
  [
    /\b(?:sent|send|sending) it back\b.{0,30}\bname\b|\b(?:company )?name on the (?:invoice|bill|paper)\b/i,
    "corrected invoice",
  ],
  [
    /\bbank details?\b.{0,20}\b(?:never|not|weren['’]?t|missing)\b|\brouting (?:information|number|details)\b/i,
    "bank details",
  ],
  [
    /\bno (?:gst|pan|tax)\b.{0,12}\b(?:number|no\.?|details?)?\b.{0,12}\bon (?:your|the) (?:bill|invoice)|\b(?:gst|pan|tax number)\b.{0,12}\bis on (?:your|the) (?:bill|invoice)\b/i,
    "GST or PAN number",
  ],
  [
    /\b(?:corrected|updated|revised|final) (?:deliverables?|files?|portfolio pieces|artwork|designs?)\b/i,
    "corrected files",
  ],
  [
    /\b(?:never|not|isn['’]?t|wasn['’]?t) (?:added|registered|set ?up|created|listed|onboarded) as (?:a )?vendor|\bno vendor (?:form|code)|\bvendor form\b.{0,30}\b(?:kahan|where|missing|pending|bhej\w*|chahiye)/i,
    "vendor form",
  ],
  [/\bneed\b.{0,12}\bbank letter\b/i, "bank letter"],
  [/\bcancel+ed cheque\b(?!.{0,20}\b(?:from my|mil gaya|received|got it)\b)/i, "cancelled cheque"],
  [
    /\b(?:(?:money|payment|transfer|amount|paisa|paise|neft|imps|it)\b.{0,20}\b(?:bounced|failed|returned)\b|payment came back|(?:account|bank) (?:details? )?mismatch|(?:transaction|payment|transfer)\b.{0,12}\b(?:returned|rejected)|bank rejected|account (?:number|no\.?|details?)\b.{0,30}\b(?:wrong|invalid|incorrect|galat)|(?:wrong|invalid|incorrect|old) (?:account|ifsc|bank)|(?:acc?ount|bank) (?:info\w*|details?|number)\b.{0,20}\b(?:old|outdated|not valid)|(?:money|payment|amount|transfer|paisa|paise|it)\b.{0,30}\b(?:came back|bounced back|got returned|was returned|got reversed|was reversed|wapas aa ga\w*)|account\b.{0,20}\b(?:is |was )?(?:closed|inactive|frozen))\b/i,
    "correct bank details",
  ],
  [
    /\b(?:upi|g-?pay|google pay|phone ?pe|paytm)\b.{0,25}\b(?:id|number|no|share|send|bhej\w*|do|de)\b|\b(?:share|send|bhej\w*)\b.{0,20}\b(?:upi|g-?pay|phone ?pe|paytm)\b/i,
    "UPI or bank details",
  ],
  [
    /\b(?:final|source|raw|open|project) files?\b.{0,40}\b(?:not|never|didn['’]?t|missing|pending|send|need|share)|\b(?:not|never|didn['’]?t)\b.{0,25}\b(?:final|source|raw|open) files?\b/i,
    "final files",
  ],
  [
    /(?<!\b(?:invoice|bill) )\b(?:link|files?|drive|folder|access)\b.{0,25}\b(?:expired|not (?:opening|working)|denied|resend)|\bresend\b.{0,15}\b(?:link|files?|drive)/i,
    "working link to the files",
  ],
  [
    /\bform\b.{0,15}\b(?:not (?:ready|filled|received|complete|submitted|there)|pending|incomplete|empty|blank|missing)\b/i,
    "filled form",
  ],
  [/\bform is not\b/i, "filled form"],
  [
    /\b(?:invoice|bill)\b.{0,30}\b(?:corrupt\w*|not opening|won['’]?t open|khul nahi|nahi khul|blurr?ed|unreadable)|\b(?:corrupt\w*|unreadable) (?:invoice|bill)\b/i,
    "invoice",
  ],
  [
    /\b(?:need\w*|requir\w*|accepts?|only|ask\w*|wants?|send|courier|bhej\w*|submit|waiting for)\b.{0,40}\b(?:hard|physical|printed|signed paper|paper|signed hard) cop(?:y|ies)\b/i,
    "signed paper copy",
  ],
  [/\b(?:send|share|show|need)\b.{0,15}\b(?:signed )?(?:contract|agreement)\b/i, "agreement"],
  [
    /\b(?:need\w*|requir\w*|submit|share|send|provide|attach\w*|missing|awaiting|waiting for|asking (?:us |me )?for|wants?|bhej\w*)\b.{0,40}\b(?:(?:proof|confirmation|certificate) of (?:delivery|completion)|(?:delivery|completion|work done) (?:proof|confirmation|certificate|note|receipt))\b/i,
    "proof of delivery",
  ],
  [
    /\b(?:need\w*|requir\w*|submit|share|send|provide|missing|awaiting|waiting (?:for|on)|asking (?:us |me )?for|wants?|bhej\w*|without)\b.{0,25}\bpan\b|\bpan\b.{0,20}\b(?:needed|required|missing|pending|chahiye|bhej\w*|do|de)\b/i,
    "PAN card",
  ],
  [
    /\b(?:need|send|share|what is|without|missing|where is)\b(?! (?:a |the )?(?:new|fresh|valid|renewed)\b).{0,15}\b(?:p\.?o\.?|purchase order)\b(?! box)/i,
    "purchase order",
  ],
  [
    /\b(?:send|share|need|want|missing|require\w*|bhej\w*)\b.{0,20}\b(?:tds|gst|msme|udyam|lower deduction)\b.{0,12}\b(?:certificate|registration|form|return)\b/i,
    "tax certificate",
  ],
];
/** Names this file gives to a paper. They are safe to say back, whatever words the client used. */
export const ourNames = new Set(needs.map(([, what]) => what));
export const named = (text: string) => [
  ...needs.filter(([is]) => is.test(text)).map(([, what]) => what),
  ...itemised(text),
];
/** "Only two things left: the posting date proof and usage period." Kept in their words. */
function itemised(text: string): string[] {
  const after = text.match(
    /\b(?:(?:one|two|three|four|\d) (?:things? |points? |documents? |docs |papers |items? |details )?|(?:things?|points?|documents?|docs|papers|items?|details) )(?:are |is )?(?:still )?(?:left|pending|remaining|missing|needed|required|open)\s*[:,\-–]\s*([^.?!\n]{3,120})/i,
  )?.[1];
  // "Can't process without proof of delivery." An approval or somebody else's money isn't ours to send.
  const without = text.match(
    /\b(?:can['’]?t|cannot|can not|unable to|won['’]?t be able to|not possible to|nahi)\b.{0,30}\bwithout (?!.{0,20}\b(?:p\.?o|purchase order|approv\w*|sign\w*|brand|client|payment|budget|funds?|him|her|them|you|us|it|this|that|permission)\b)([^.?!,\n]{3,60})/i,
  )?.[1];
  return (after ?? without ?? "")
    .split(/,|&|\band\b|\baur\b/i)
    .map((p) => p.replace(/^\s*(?:the|a|an|your)\s+/i, "").trim())
    .filter((p) => p.length >= 3 && p.length <= 40)
    .slice(0, 5);
}
/** They are waiting for something from the creator's side, without saying what. */
export const waitsOnUs = (text: string) =>
  /\b(?:(?:waiting (?:for|on|hai)|pending|need|awaiting)\b.{0,30}\b(?:from (?:you|u|ya|(?:your|ur|u) (?:side|end))|aapki (?:taraf|side) se|(?:tum|aap) ?se)|(?:you|aap)(?: still)? (?:haven['’]?t|have not|didn['’]?t|did not|ne nahi|yet to) (?:sent?|shared?|given?|bheja|diya|submit\w*|upload\w*)|pending (?:at|on) your (?:side|end))\b/i.test(
    text,
  );

/** Why the creator's own words can't go to a client in Collectant's name, or null when they can. */
export function cannotPass(text: string): string | null {
  if (
    /\b(?:legal (?:notice|action)|lawyers?|advocate|police|fir|lawsuit|sue (?:you|them)|consumer court|(?:go|take|drag) .{0,15}\bcourt)\b/i.test(
      text,
    )
  )
    return "I don’t send anything about lawyers, police or courts.";
  if (
    /\b(?:shame(?:less|ful)?|expose you|fraud(?:s|ster|iya)?|cheat(?:er|ers|ed|ing|s)?|thie(?:f|ves)|chor|dhokebaa[zj]|scam(?:mers?|sters?)?|liars?|idiots?|stupid|blacklist|or else|f+u+c+k\w*|bastards?|bitch\w*|sa+la|harami|kamin[ae]|go(?:ing)? public|post (?:this|about you) (?:online|everywhere))\b/i.test(
      text,
    )
  )
    return "I don’t send insults or threats. They make people pay later, not sooner.";
  if (/\b(?:otp|cvv|(?:upi|atm) pin|password is)\b/i.test(text))
    return "Never share an OTP, PIN or password, with anyone.";
  return null;
}
