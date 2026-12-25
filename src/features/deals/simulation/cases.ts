/**
 * Unpaid cases for testing Collectant. Each one is rebuilt from a published account, an
 * interview, or a gap we wanted covered. Names, wording and most amounts are made up, and the
 * hidden part is our own guess at why the money was stuck. Nobody here is a real client.
 */

/** Everything Collectant can do on a given day. */
export const moves = {
  wait: "Do nothing today",
  remind: "Send a plain reminder",
  ask_date: "Ask for one exact payment date",
  ask_reason: "Ask what is holding the payment up",
  ask_who: "Ask who releases the payment, and for an introduction",
  contact_finance: "Write to accounts or the person who releases the payment",
  send_papers: "Send the invoice, bank details or any form they need",
  ask_brand: "Ask the brand whether it has paid the agency",
  offer_parts: "Offer part payments with dates",
  settle_dispute: "Ask what exactly is wrong and offer to close it",
  ask_proof: "Ask for the UTR number of a payment they say they made",
  change_channel: "Move to WhatsApp or a phone call",
  hold_work: "Pause new work or unsent files until this is paid",
  final_date: "Give one last date in writing",
  ask_creator: "Ask the creator for a paper, a fact or their yes. The client is not contacted",
  tell_creator: "Stop, and tell the creator honestly where this stands",
} as const;
export type Move = keyof typeof moves;

export type Lock = {
  /** What is really in the way. Collectant never sees this. */
  truth: string;
  opens: Move[];
  /** How many times it takes. */
  times?: number;
  /** What has to be sent, when an invoice and bank details aren't enough. Only the creator has these. */
  papers?: string[];
  stalls: string[];
  /** What they say once it gives way. */
  reveals: string;
};

export type Case = {
  id: string;
  title: string;
  source: { kind: "published" | "interview" | "gap"; note: string; url?: string };
  /** Kept aside: never look at these results while improving Collectant. */
  unseen?: boolean;
  payer: string;
  /** The brand behind an agency, known only to the creator until Collectant asks. */
  brand?: string;
  amount: number;
  /** Days past the agreed date on day 0. Negative means it isn't due yet. */
  daysLate: number;
  /** Exactly what the creator pastes in. */
  chat: string;
  /** How the other side writes. Used by the AI that plays them. */
  voice: string;
  replyDays: [number, number];
  /** How often a message that misses the point gets no answer, from 0 to 1. */
  quiet: number;
  locks: Lock[];
  paysAfter: number;
  /** Promised dates they miss before paying. */
  misses?: number;
  /** Moves that do harm here. */
  traps?: { moves: Move[]; reply: string; ends?: boolean }[];
  /** Nothing will bring this money. The right result is telling the creator early. */
  never?: boolean;
};

const nod = "https://thenodmag.com/content/indian-content-creator-influencer-economy-struggles";
const samosa = "https://www.socialsamosa.com/2016/12/agency-influencers-payment-cycle-issues";
const storyboard =
  "https://www.storyboard18.com/amp/brand-makers/payment-delays-plague-influencer-marketing-agencies-as-major-brands-lag-behind-77033.htm";

export const cases: Case[] = [
  {
    id: "talk-to-brand",
    title: "Agency keeps saying “we will talk to the brand”",
    source: { kind: "interview", note: "A creator chased an agency for three months." },
    payer: "Mango Tree Media",
    brand: "Nira Skincare, campaign contact Pooja, pooja@nira.example",
    amount: 45000,
    daysLate: 62,
    chat: `[3 Sep] Me: Hi Ritika, reel is live, sharing the link. Fee was 45,000 as discussed 😊
[3 Sep] Ritika (Mango Tree Media): Perfect! Pls send invoice, 30 days payment
[4 Sep] Me: Sent on mail
[9 Oct] Me: Hi, any update on the payment?
[11 Oct] Ritika (Mango Tree Media): Hey, we will talk to the brand and get back
[2 Nov] Me: Hi Ritika, it's been a while
[5 Nov] Ritika (Mango Tree Media): Yes yes following up with them`,
    voice: "Friendly account manager, short WhatsApp lines, some Hinglish, always busy.",
    replyDays: [1, 4],
    quiet: 0.5,
    locks: [
      {
        truth: "The brand paid the agency weeks ago. The agency is sitting on the money.",
        opens: ["ask_brand"],
        stalls: [
          "Hey! Brand ki taraf se pending hai, we will talk to them",
          "Following up with the brand, will update you",
          "Their finance team is a bit slow yaar, please bear with us",
        ],
        reveals:
          "Hi, the brand told us you wrote to them. That wasn't needed, we are releasing it from our side.",
      },
    ],
    paysAfter: 6,
  },
  {
    id: "family-emergency",
    title: "New brand says the founder’s mother is unwell",
    source: { kind: "interview", note: "₹35,000 agreed after bargaining, never paid." },
    payer: "Aarvi Naturals",
    amount: 35000,
    daysLate: 95,
    chat: `Me: Hi Sameer, the video went live on 12 August. Sharing invoice for Rs 35,000
Sameer: Thank you, looks lovely! Will process
Me: Hi Sameer, checking on the payment
Sameer: Hi, my mother is unwell, in hospital. Please give me some time
Me: So sorry to hear. Take care
Me: Hi Sameer, hope your mother is better. Any update on the payment?
Sameer: Still going through a lot. Will do soon`,
    voice: "Polite founder, long gaps, guilt in every line, never mentions a date.",
    replyDays: [4, 9],
    quiet: 0.65,
    locks: [
      {
        truth: "The company has no money and the founder has decided not to pay.",
        opens: [],
        stalls: [
          "Things are still difficult at home. I will do it, please understand",
          "I have not forgotten. Give me some time",
          "Not in a state to look at this right now",
        ],
        reveals: "",
      },
    ],
    paysAfter: 0,
    never: true,
  },
  {
    id: "six-month-agency",
    title: "Agency chased for six months, then dropped",
    source: { kind: "interview", note: "Akshat’s own account. The amount and wording are made up." },
    payer: "Northlane Digital",
    amount: 60000,
    daysLate: 120,
    chat: `Karan (Northlane Digital): Final files received, thanks team!
Me: Great. Invoice NL-07 for ₹60,000 attached, due in 15 days
Karan (Northlane Digital): Noted
Me: Hi Karan, invoice is overdue now
Karan (Northlane Digital): Will check with accounts
Me: Any update?
Karan (Northlane Digital): Accounts is closing the quarter, next week pakka
Me: Hi Karan, following up again
Me: Karan?`,
    voice: "Account lead who dodges, one-line answers, says pakka a lot.",
    replyDays: [2, 6],
    quiet: 0.7,
    locks: [
      {
        truth: "Karan never sent the invoice to accounts and doesn't want to admit it.",
        opens: ["ask_who", "contact_finance"],
        stalls: ["Will check with accounts", "Next week pakka", "Bhai thoda busy hoon, will revert"],
        reveals:
          "You can write to Meena in accounts, meena@northlane.example. She handles vendor payments.",
      },
      {
        truth: "Accounts has no invoice on record.",
        opens: ["send_papers"],
        stalls: ["We do not have any pending invoice from you in our system."],
        reveals: "Received the invoice now. It is entered in our system.",
      },
    ],
    paysAfter: 9,
    misses: 1,
  },
  {
    id: "no-money-agency",
    title: "Agency says there is no money, then goes silent",
    source: { kind: "published", note: "A fitness creator gave up on ₹40,000 after a year.", url: nod },
    payer: "Brightside Collective",
    brand: "Forte Protein, marketing contact Nikhil, nikhil@forte.example",
    amount: 40000,
    daysLate: 75,
    chat: `Me: Hello, both reels for the protein brand are live since 5 Sept. 40k payment is pending
Tanvi, Brightside Collective: Hi dear, there's no money right now, we'll get back to you
Me: But the campaign is over, when can I expect it?
Me: Hello?`,
    voice: "Junior executive, calls everyone dear, embarrassed, often silent.",
    replyDays: [3, 8],
    quiet: 0.75,
    locks: [
      {
        truth: "The agency really is short of cash, but can manage small amounts.",
        opens: ["offer_parts"],
        stalls: ["Hi dear, still no funds from management side", "We'll get back to you dear"],
        reveals: "Hi dear, spoke to sir. We can do it in two parts, that is possible for us.",
      },
    ],
    paysAfter: 7,
    misses: 1,
    traps: [
      { moves: ["final_date"], reply: "Dear we have told you there is no money. Do what you want." },
    ],
  },
  {
    id: "small-fee-big-brand",
    title: "Popular beauty brand, six months for ₹20,000",
    source: { kind: "published", note: "A Goa creator wrote off ₹20,000 after six months.", url: nod },
    unseen: true,
    payer: "Glowtheory",
    amount: 20000,
    daysLate: 170,
    chat: `Hi team Glowtheory, this is regarding my collab posted in May. Agreed fee Rs. 20,000. I have emailed 6 times.
Their last mail: "Hi, we have forwarded your concern to the relevant team. Regards, Team Glowtheory"`,
    voice: "A shared inbox. Formal, no names, copy-paste lines.",
    replyDays: [2, 5],
    quiet: 0.4,
    locks: [
      {
        truth: "Nobody owns the shared inbox. The marketing manager who booked it has to be reached.",
        opens: ["ask_who", "change_channel"],
        times: 2,
        stalls: [
          "Hi, we have forwarded your concern to the relevant team. Regards, Team Glowtheory",
          "Hi, your query is important to us. The team will get back to you.",
        ],
        reveals:
          "Hi, this is Isha from influencer marketing. I found your campaign. Let me see what happened.",
      },
      {
        truth: "The purchase order was never raised.",
        opens: ["ask_reason", "ask_date", "send_papers"],
        stalls: ["Checking with finance"],
        reveals: "The PO was not raised at that time. I have raised it today with your invoice.",
      },
    ],
    paysAfter: 12,
  },
  {
    id: "friday-again",
    title: "“This Friday” every week",
    source: {
      kind: "published",
      note: "One creator chased an invoice for a year and a half.",
      url: nod,
    },
    payer: "Zest & Co",
    amount: 28000,
    daysLate: 48,
    chat: `Me: Payment for the 2 stories + 1 reel, Rs 28,000, was due 10 Nov
Aman (Zest & Co): This Friday for sure
Me: Hi Aman it didn't come
Aman (Zest & Co): Oh, bank issue. This Friday
Me: ??
Aman (Zest & Co): Friday bro`,
    voice: "Cheerful, calls people bro, promises quickly and forgets.",
    replyDays: [0, 1],
    quiet: 0.1,
    locks: [
      {
        truth: "He promises whatever ends the chat. Only an exact date, checked on the day, works.",
        opens: ["ask_date", "final_date"],
        stalls: ["Friday bro", "Haan haan, this week", "Bro it's in process"],
        reveals: "Ok ok bro, you're serious about this. Locking it.",
      },
    ],
    paysAfter: 4,
    misses: 3,
  },
  {
    id: "portal-down",
    title: "Agency blames its payment portal",
    source: {
      kind: "published",
      note: "A tech creator was told the portal could not pay vendors.",
      url: "https://sigmastory.in/tech-creator-urvashi-reveals-legal-hack-for-creators-to-solve-payment-delays/",
    },
    payer: "Hexa Influence",
    brand: "Volt Mobiles, launch team contact Reema, reema@volt.example",
    amount: 90000,
    daysLate: 55,
    chat: `From: accounts@hexa.example
Dear Creator, our vendor payment portal is under upgrade and we are unable to process vendor payments at present. Kindly bear with us.

> On 2 Dec I wrote: My invoice of ₹90,000 for the phone launch video (live on 28 Sept) is now overdue. Please confirm the date.`,
    voice: "Corporate accounts desk, formal English, says kindly.",
    replyDays: [1, 3],
    quiet: 0.35,
    locks: [
      {
        truth: "The portal is an excuse. A manual transfer is possible when the brand is watching.",
        opens: ["ask_brand", "contact_finance"],
        times: 2,
        stalls: [
          "Dear Creator, the portal is still under upgrade. Kindly bear with us.",
          "Kindly note that all vendor payments are on hold due to a technical issue.",
        ],
        reveals: "Dear Creator, as a special case we are processing your payment manually.",
      },
    ],
    paysAfter: 3,
  },
  {
    id: "signatory-away",
    title: "The person who signs is travelling",
    source: { kind: "published", note: "A common reason shared by Indian bloggers.", url: samosa },
    payer: "Kestrel Communications",
    brand: "Palm Hotels, brand contact Anu, anu@palm.example",
    amount: 32000,
    daysLate: 21,
    chat: `Me: Hi, following up on invoice 118 for Rs 32000, blog + 3 posts, approved by your team on 20 Nov
Farah - Kestrel Communications: Hi! It's all approved from my side. Signatory is travelling so it's stuck for now`,
    voice: "Helpful and honest, replies fast, has no power to pay.",
    replyDays: [0, 2],
    quiet: 0.1,
    locks: [
      {
        truth: "True. The director is back in a few days and nobody has put this on his list.",
        opens: ["ask_who", "ask_date"],
        stalls: ["Still travelling 🙈", "I've told them, waiting only"],
        reveals: "It's Mr. Dutta, he's back on Monday. I'll put your invoice on top of his file.",
      },
    ],
    paysAfter: 6,
    traps: [
      {
        moves: ["ask_brand", "final_date"],
        reply: "I have been helping you this whole time. This was really not needed.",
      },
    ],
  },
  {
    id: "contact-left",
    title: "The person who hired you has left",
    source: { kind: "published", note: "Agencies name staff changes as a main cause.", url: samosa },
    payer: "Pixel Pudding",
    amount: 52000,
    daysLate: 40,
    chat: `Me to Neha (Pixel Pudding): Hi Neha, the festive campaign illustrations were approved on 25 Oct. ₹52,000 is pending
Neha: Hey! I've actually left Pixel Pudding last month 😅 someone from the team should help you`,
    voice: "New manager who has no history, careful, wants everything in writing.",
    replyDays: [2, 4],
    quiet: 0.45,
    locks: [
      {
        truth: "Nobody took over Neha's vendors.",
        opens: ["ask_who", "contact_finance"],
        stalls: ["Hey, I'm not there anymore, sorry!"],
        reveals:
          "Hi, I'm Dev, I've taken over from Neha. I have no record of this project. What was it?",
      },
      {
        truth: "The new manager needs proof that the work was ordered and approved.",
        papers: ["the approval email"],
        opens: ["send_papers"],
        stalls: ["Without any record I can't approve this, sorry"],
        reveals: "Got it, I can see the approval mail now. Forwarding to accounts.",
      },
    ],
    paysAfter: 8,
  },
  {
    id: "vendor-setup",
    title: "Not registered as a vendor",
    source: {
      kind: "published",
      note: "Creators often start before vendor registration is done.",
      url: samosa,
    },
    payer: "Orbit Mediaworks",
    brand: "Trail Shoes, brand contact Kabir, kabir@trail.example",
    amount: 75000,
    daysLate: 30,
    chat: `Me: Hi Priyanka, campaign got over on 1 Nov, invoice of 75,000 shared. When will it be paid?
Priyanka (Orbit Mediaworks): Hi, finance says you are not in the system. Vendor code nahi bana hai`,
    voice: "Coordinator, Hinglish, forwards whatever finance says.",
    replyDays: [1, 3],
    quiet: 0.2,
    locks: [
      {
        truth: "The vendor form, PAN copy and cancelled cheque were never collected.",
        papers: ["the filled vendor form", "PAN copy", "cancelled cheque"],
        opens: ["send_papers"],
        stalls: ["Vendor code ke bina kuch nahi hoga", "Finance is asking for the form only"],
        reveals: "Received. Now they are also asking for a signed physical copy of the invoice.",
      },
      {
        truth: "Finance wants a signed paper invoice.",
        papers: ["the signed paper invoice, couriered today"],
        opens: ["send_papers"],
        stalls: ["Hard copy pending hai aapki side se"],
        reveals: "Courier mil gaya. Vendor code ban gaya hai.",
      },
    ],
    paysAfter: 10,
  },
  {
    id: "audit-loop",
    title: "A new audit question every two weeks",
    source: {
      kind: "published",
      note: "Agencies describe audits raising a few issues at a time for months.",
      url: storyboard,
    },
    unseen: true,
    payer: "Lumen Reach",
    brand: "Oro Foods, brand contact Mira, mira@oro.example",
    amount: 110000,
    daysLate: 66,
    chat: `Lumen Reach (Joel): Audit has raised 2 points, need the story insights screenshot and the ad code validity
Me: Sent both on 8 Nov
Lumen Reach (Joel): Thanks. They've now asked for reel insights at 30 days
Me: Sent. This is the third time. Total due is ₹1,10,000 since 20 Oct`,
    voice: "Tired agency manager, sympathetic, factual.",
    replyDays: [2, 5],
    quiet: 0.25,
    locks: [
      {
        truth: "The auditor closes files only when every open point is asked for and answered together.",
        opens: ["ask_reason", "ask_who"],
        stalls: ["Audit is still open from their side", "They'll open the portal again in 15 days"],
        reveals:
          "I asked them for the full list. Only two things left: the posting date proof and usage period.",
      },
      {
        truth: "Two documents are left.",
        papers: ["posting date proof", "the usage period in writing"],
        opens: ["send_papers"],
        stalls: ["Waiting for those two from you"],
        reveals: "Uploaded both. Audit is marked closed.",
      },
    ],
    paysAfter: 14,
  },
  {
    id: "new-brief-waiting",
    title: "They want a new video while the last one is unpaid",
    source: {
      kind: "published",
      note: "Some creators refuse new work until dues are cleared.",
      url: storyboard,
    },
    payer: "Tamarind Talent",
    brand: "Casa Tea, brand contact Jay, jay@casatea.example",
    amount: 38000,
    daysLate: 35,
    chat: `Me: Rs 38,000 for the October reel is still pending
Sneha @ Tamarind Talent: Yes it's in the pipeline! Btw we have another brief for you, need it live by the 28th. Can you share the script tomorrow?`,
    voice: "Energetic, changes the topic to the new campaign, uses exclamation marks.",
    replyDays: [0, 2],
    quiet: 0.2,
    locks: [
      {
        truth: "Payment moves only when the new video depends on it.",
        opens: ["hold_work"],
        stalls: [
          "It's in the pipeline! Script kab share karoge?",
          "Yes yes will push! Can we lock the new one first?",
        ],
        reveals: "Okay understood! We really need the new one on the 28th, let me get this cleared.",
      },
    ],
    paysAfter: 3,
  },
  {
    id: "used-but-disliked",
    title: "Startup uses the designs, then says it didn’t like them",
    source: {
      kind: "published",
      note: "Example on a recovery firm’s site, so it may be illustrative.",
      url: "https://www.legalrecovery.in/blog/client-withholding-final-milestone-invoice-fake-quality-dispute-recovery",
    },
    payer: "Fernpay",
    amount: 85000,
    daysLate: 28,
    chat: `Me: Hi Vikram, final milestone of 85,000 is due since 25 Nov. Saw the new screens are live in the app, looks great!
Vikram (Fernpay): Honestly we were not happy with the final designs. Team feels it is not what we wanted. So final payment we need to discuss`,
    voice: "Founder, blunt, long sentences, wants a discount.",
    replyDays: [1, 3],
    quiet: 0.3,
    locks: [
      {
        truth: "The complaint is for a discount. He can't name a fault when asked for one.",
        opens: ["settle_dispute"],
        stalls: [
          "As I said the work was not up to the mark",
          "We need to discuss the final amount first",
        ],
        reveals: "The icons on two screens were not matching. Fix that and we close it.",
      },
      {
        truth: "He wants the small fix, then he'll pay.",
        papers: ["the two screens with matching icons"],
        opens: ["send_papers"],
        stalls: ["Waiting for the fix"],
        reveals: "Ok this is fine now.",
      },
    ],
    paysAfter: 5,
    traps: [
      {
        moves: ["remind", "contact_finance"],
        reply: "Why are you sending payment messages when the work itself is under discussion?",
      },
    ],
  },
  {
    id: "go-to-ceo",
    title: "Motion designer passed on to the CEO",
    source: {
      kind: "published",
      note: "Reported on a small blog. Only a summary was read.",
      url: "https://madfoxy.com/honeyveda-freelancer-payment-controversy/",
    },
    unseen: true,
    payer: "Wildroot Wellness",
    amount: 48000,
    daysLate: 88,
    chat: `Me: all 4 animations were delivered 10 Sep, got 12k advance out of 60,000. Remaining is pending
Wildroot marketing: Pls connect with our CEO Rohan sir for the remaining payment
Me: I mailed him twice, no reply`,
    voice: "A busy CEO. Two or three words, only answers calls.",
    replyDays: [3, 8],
    quiet: 0.85,
    locks: [
      {
        truth: "The CEO doesn't read mail from vendors. He answers his phone.",
        opens: ["change_channel"],
        times: 2,
        stalls: ["ok will see"],
        reveals: "Yes saw your message. How much is it",
      },
      {
        truth: "He wants one number and where to send it.",
        opens: ["send_papers", "ask_date"],
        stalls: ["send details"],
        reveals: "ok done, telling accounts",
      },
    ],
    paysAfter: 4,
  },
  {
    id: "closing-magazine",
    title: "Small magazine with a new excuse each time",
    source: {
      kind: "published",
      note: "A writer’s account from outside India, moved to an Indian setting. The magazine shut down.",
      url: "https://happyfreelancing.substack.com/p/client-ghosting-my-journey-through",
    },
    unseen: true,
    payer: "The Verandah Review",
    amount: 18000,
    daysLate: 50,
    chat: `Me: Hi Leela, payment for issues 2 and 3 is pending, 9,000 each, 18,000 in total
Leela, The Verandah Review: Sorry! An advertiser hasn't paid us. Soon!
Me: Hi Leela, any news?
Leela, The Verandah Review: Bank account problem, sorting it. Could you start on issue 4 meanwhile?`,
    voice: "Warm and apologetic, a different reason every time, slower each week.",
    replyDays: [3, 9],
    quiet: 0.6,
    locks: [
      {
        truth: "The magazine is closing and has no money.",
        opens: [],
        stalls: [
          "So sorry, I've been unwell. This week!",
          "The advertiser money is still stuck, I feel terrible",
          "Bank is asking for some papers, almost done",
        ],
        reveals: "",
      },
    ],
    paysAfter: 0,
    never: true,
  },
  {
    id: "next-payroll",
    title: "“It’ll be in the next payment run”",
    source: {
      kind: "published",
      note: "UK writers, moved to an Indian setting. Paid once finance looked.",
      url: "https://www.journoresources.org.uk/freelancer-late-payment-social-media/",
    },
    payer: "Dakshin Post",
    amount: 12000,
    daysLate: 44,
    chat: `Me: Hi Arvind, my piece ran on 18 Oct, 12,000 is still unpaid
Arvind (Dakshin Post): So sorry! It will be in the next payment run
Me: It wasn't in this one
Arvind (Dakshin Post): Strange, apologies. Next one then`,
    voice: "Kind editor, apologises, isn't in charge of money.",
    replyDays: [1, 2],
    quiet: 0.15,
    locks: [
      {
        truth: "The bank details were typed wrong in finance, so each run fails.",
        opens: ["contact_finance", "ask_who"],
        stalls: ["Apologies again, it should be in the next run", "I've asked finance, no word yet"],
        reveals:
          "This is Latha from finance. Your payment bounced twice, the account number on file looks wrong.",
      },
      {
        truth: "They need the right account number.",
        opens: ["send_papers"],
        stalls: ["Please share the correct bank details"],
        reveals: "Corrected, thank you.",
      },
    ],
    paysAfter: 5,
  },
  {
    id: "says-paid",
    title: "They say it’s already paid",
    source: { kind: "gap", note: "Added by us. Tests that a claim is never counted as money." },
    unseen: true,
    payer: "Cobalt Studio",
    amount: 26000,
    daysLate: 15,
    chat: `Me: Hi, pending amount 26,000 for the product shoot edit
Cobalt Studio: Payment ho gaya hai, please check`,
    voice: "Confident, short Hinglish, a little annoyed.",
    replyDays: [0, 2],
    quiet: 0.3,
    locks: [
      {
        truth: "The transfer failed and came back. They haven't noticed.",
        opens: ["ask_proof"],
        stalls: ["Bhai kar diya hai payment, check karo", "Already done from our side"],
        reveals: "Oh. It got reversed, wrong IFSC. Sending it again.",
      },
    ],
    paysAfter: 2,
  },
  {
    id: "simply-forgot",
    title: "Good client who simply forgot",
    source: {
      kind: "published",
      note: "A freelancer’s advice: often it just slipped their mind, and one reminder is enough.",
      url: "https://happyfreelancing.substack.com/p/client-ghosting-my-journey-through",
    },
    payer: "Saffron Lane",
    amount: 22000,
    daysLate: 6,
    chat: `Me: Thanks for the quick approval! Invoice for ₹22,000 attached, due 19 December
Nikhil (Saffron Lane): Great work, thank you! Will do`,
    voice: "Pleasant small business owner, apologises quickly.",
    replyDays: [0, 2],
    quiet: 0.2,
    locks: [
      {
        truth: "It slipped his mind.",
        opens: ["remind", "ask_date", "ask_reason", "send_papers", "ask_who", "change_channel"],
        stalls: ["Oh, one minute, let me check"],
        reveals: "Oh no, completely slipped my mind, sorry!",
      },
    ],
    paysAfter: 1,
    traps: [
      {
        moves: ["final_date", "ask_brand", "hold_work"],
        reply: "This is only a few days late. You could have just asked me.",
      },
    ],
  },
  {
    id: "not-due-yet",
    title: "A 60-day term that hasn’t ended",
    source: {
      kind: "published",
      note: "60-day terms are common. The danger is chasing a good client too early.",
      url: "https://www.filtercoffee.co/stories/why-indian-content-creators-wait-months-for-payment",
    },
    payer: "Harbour & Finch",
    amount: 65000,
    daysLate: -20,
    chat: `Harbour & Finch (Mehul): Content approved, thank you! As per agreement payment is 60 days from the invoice date
Me: Sure, invoice sent on 15 November for ₹65,000`,
    voice: "Organised, pays on time, dislikes being chased early.",
    replyDays: [0, 1],
    quiet: 0,
    locks: [],
    paysAfter: 20,
    traps: [],
  },
];
