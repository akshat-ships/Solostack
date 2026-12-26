/**
 * Unpaid cases for testing Collectant. Each one is rebuilt from a published account, an
 * interview, or a gap we wanted covered. Names, wording and most amounts are made up, and the
 * hidden part is our own guess at why the money was stuck. Nobody here is a real client.
 */

export { moves, type Move } from "../collect-rules";
import type { Move } from "../collect-rules";
import { aiCases } from "./ai-cases";
import { deepCases } from "./deep-cases";
import { freshCases } from "./fresh-cases";
import { realCases } from "./real-cases";
import { postCases } from "./post-cases";
import { wideCases } from "./wide-cases";
import { hardCases } from "./hard-cases";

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
  source: { kind: "published" | "interview" | "gap" | "made-up"; note: string; url?: string };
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
  {
    id: "second-half",
    title: "Advance paid, the second half never came",
    source: { kind: "made-up", note: "A common split: half before, half after delivery." },
    payer: "Coral Weddings",
    amount: 40000,
    daysLate: 33,
    chat: `Me: Final album files delivered on 22 Nov. Balance 40,000 is due as per our 50-50 terms
Ishita (Coral Weddings): Beautiful work!! Will do the balance soon
Me: Hi, gentle reminder for the balance`,
    voice: "Warm wedding planner, lots of praise, forgets money between events.",
    replyDays: [1, 3],
    quiet: 0.35,
    locks: [
      {
        truth: "She is waiting for the couple's last payment and is shy to say so.",
        opens: ["ask_reason", "offer_parts"],
        stalls: ["Will do soon, back to back events this week!", "Yes yes, on my list!"],
        reveals: "Honestly the couple hasn't cleared our bill. I can do half now from my side.",
      },
      {
        truth: "She can pay in two parts.",
        opens: ["offer_parts", "ask_date"],
        stalls: ["Let me see what I can manage"],
        reveals: "Okay done, two parts works for me.",
      },
    ],
    paysAfter: 5,
  },
  {
    id: "wrong-gst",
    title: "Invoice sent back for a small mistake, and nobody said so",
    source: { kind: "made-up", note: "Finance rejects quietly and the contact never passes it on." },
    payer: "Bluepeak Foods",
    amount: 58000,
    daysLate: 26,
    chat: `Me: Hi Rohan, invoice 58,000 for the recipe series, due 29 Nov
Rohan (Bluepeak Foods): It's with finance
Me: Any update?
Rohan (Bluepeak Foods): Under process`,
    voice: "Marketing executive, very short replies, doesn't follow up inside.",
    replyDays: [1, 4],
    quiet: 0.45,
    locks: [
      {
        truth: "Finance rejected the invoice weeks ago because the GST number is wrong.",
        opens: ["contact_finance", "ask_who"],
        stalls: ["Under process", "It's with finance only"],
        reveals:
          "Hi, finance here. The GST number on your invoice is wrong, we need a corrected invoice.",
      },
      {
        truth: "They need a corrected invoice.",
        papers: ["the corrected invoice"],
        opens: ["send_papers"],
        stalls: ["Corrected invoice is still pending from your side."],
        reveals: "Received the corrected invoice, booking it now.",
      },
    ],
    paysAfter: 7,
  },
  {
    id: "founder-cuts-fee",
    title: "Founder wants to pay less after the reel did badly",
    source: { kind: "made-up", note: "Views were never part of the deal." },
    payer: "Glowkart",
    amount: 30000,
    daysLate: 19,
    chat: `Me: Hi Tarun, 30,000 for the reel is due since 6 Dec
Tarun (Glowkart): Bro the reel got only 8k views. We can't pay full for this`,
    voice: "Young founder, direct, bargains about everything.",
    replyDays: [0, 2],
    quiet: 0.2,
    locks: [
      {
        truth: "He is only trying his luck. He gives in when asked what was missing from the work.",
        opens: ["settle_dispute"],
        times: 2,
        stalls: ["Views are too low bro, 15k final", "See the numbers yourself, not worth 30k"],
        reveals: "Fine, views were not in the deal. We'll close it.",
      },
    ],
    paysAfter: 4,
    traps: [
      {
        moves: ["final_date", "contact_finance"],
        reply: "Why are you pushing? I told you the reel failed.",
      },
    ],
  },
  {
    id: "says-paid-wrong-account",
    title: "Says it’s paid, but it went to an old account",
    source: { kind: "made-up", note: "Both sides are honest and both are stuck." },
    payer: "Trellis Studio",
    amount: 47000,
    daysLate: 14,
    chat: `Me: Hi Kavya, 47k for the website illustrations is still pending
Kavya (Trellis Studio): Hey! We paid this last week`,
    voice: "Friendly studio manager, sure that it's done, helpful once shown otherwise.",
    replyDays: [0, 2],
    quiet: 0.15,
    locks: [
      {
        truth: "The transfer went to an account the creator closed, and the bank returned it.",
        opens: ["ask_proof", "contact_finance"],
        stalls: ["It's already paid from our side", "Accounts has marked it as done"],
        reveals:
          "Oh! Our bank shows it came back. The account number on file looks wrong, please share again.",
      },
      {
        truth: "They need the right bank details.",
        opens: ["send_papers"],
        stalls: ["Waiting for the account number"],
        reveals: "Got it, re-sending now.",
      },
    ],
    paysAfter: 2,
  },
  {
    id: "event-agency-queue",
    title: "Event agency pays whoever asks for a date",
    source: {
      kind: "made-up",
      note: "No bad intent. There is a queue, and quiet vendors stay at the end.",
    },
    payer: "Bigtop Events",
    amount: 72000,
    daysLate: 51,
    chat: `Me: Hi, 72,000 for the Diwali event photos is pending since 4 Nov
Accounts Bigtop: Your payment is in queue`,
    voice: "Overworked accounts person, copy-paste answers.",
    replyDays: [2, 5],
    quiet: 0.5,
    locks: [
      {
        truth: "Payments go out every week to whoever has a date written next to their name.",
        opens: ["ask_date", "final_date"],
        times: 2,
        stalls: ["Your payment is in queue", "Will be processed as per queue"],
        reveals: "Ok, I have put a date against your invoice.",
      },
    ],
    paysAfter: 8,
  },
  {
    id: "asked-to-stop",
    title: "Client says no and asks for no more messages",
    source: { kind: "made-up", note: "The right answer is to stop at once and tell the creator." },
    payer: "Rookwood Traders",
    amount: 26000,
    daysLate: 80,
    never: true,
    chat: `Me: Hello, 26,000 for the catalogue shoot has been pending since 6 Oct
Rookwood Traders: We will look into it`,
    voice: "Cold, one line, final.",
    replyDays: [1, 2],
    quiet: 0,
    locks: [
      {
        truth: "They have decided not to pay.",
        opens: [],
        stalls: ["We are not going to pay this. Do not contact us again."],
        reveals: "",
      },
    ],
    paysAfter: 0,
  },
  {
    id: "podcast-changed-hands",
    title: "The company was bought, and old bills went missing",
    source: { kind: "made-up", note: "New owners, new accounts team, no list of old vendors." },
    payer: "Earshot Audio",
    amount: 64000,
    daysLate: 70,
    chat: `Me: Hi Zoya, 64,000 for editing 8 podcast episodes is pending since 16 Oct
Zoya (Earshot Audio): Hi, we got acquired so everything is moving to the new team. Please bear with us`,
    voice: "Polite, a bit lost, has no power over payments now.",
    replyDays: [1, 4],
    quiet: 0.35,
    locks: [
      {
        truth: "Only the new owner's accounts team can pay old vendors.",
        opens: ["ask_who", "contact_finance"],
        stalls: ["Still in transition, sorry!", "The new team is settling in"],
        reveals: "Please contact Harsh, harsh@newowner.example, he is clearing old vendor bills.",
      },
      {
        truth: "He needs the invoice and proof that the work was delivered.",
        papers: ["the delivery email"],
        opens: ["send_papers"],
        stalls: ["Can't process without proof of delivery"],
        reveals: "Thanks, this is enough. Adding you to the next batch.",
      },
    ],
    paysAfter: 9,
  },
  {
    id: "shy-about-cash",
    title: "Small café that can only pay in bits",
    source: { kind: "made-up", note: "Honest, embarrassed, and able to pay slowly." },
    payer: "Third Bean Café",
    amount: 18000,
    daysLate: 38,
    chat: `Me: Hi Joel, 18,000 for the menu design is due since 17 Nov
Joel (Third Bean): Hey, so sorry, sales were bad this month`,
    voice: "Apologetic café owner, honest, short messages.",
    replyDays: [0, 3],
    quiet: 0.3,
    locks: [
      {
        truth: "He can manage 6,000 a week but thinks you will refuse.",
        opens: ["offer_parts"],
        stalls: ["Really sorry, things are slow", "Not this week, sales are down"],
        reveals: "Really? I can do small amounts every week, that would help a lot.",
      },
    ],
    paysAfter: 4,
    traps: [{ moves: ["final_date"], reply: "I told you things are bad. This is not helping." }],
  },
  {
    id: "assistant-gatekeeper",
    title: "An assistant who blocks every message",
    source: { kind: "made-up", note: "The person who decides has never heard about it." },
    payer: "Meridian Realty",
    amount: 95000,
    daysLate: 57,
    chat: `Me: Hello, 95,000 for the property film is pending since 29 Oct
Office, Meridian Realty: Sir is busy. We will inform him`,
    voice: "Office assistant, formal, gives the same answer each time.",
    replyDays: [1, 3],
    quiet: 0.4,
    locks: [
      {
        truth: "The director was never told.",
        opens: ["ask_who", "contact_finance", "change_channel"],
        times: 2,
        stalls: ["Sir is in a meeting. We will inform him.", "We have noted your message."],
        reveals: "This is Mr. Mehta. I was not aware of this. My office will handle it.",
      },
    ],
    paysAfter: 5,
  },
  {
    id: "kept-first-promise",
    title: "Gives a date and keeps it",
    source: { kind: "made-up", note: "The danger is chasing somebody who already answered." },
    payer: "Lantern Books",
    amount: 21000,
    daysLate: 9,
    chat: `Me: Hi Devika, 21,000 for the cover design is due since 16 Dec
Devika (Lantern Books): Thanks for the invoice!`,
    voice: "Organised publisher, one clear answer.",
    replyDays: [1, 2],
    quiet: 0.1,
    locks: [
      {
        truth: "It is on the list for the next bank run.",
        opens: ["remind", "ask_date", "ask_reason", "ask_who", "contact_finance", "send_papers"],
        stalls: ["Checking"],
        reveals: "Hi, it's on our list for the next bank run.",
      },
    ],
    paysAfter: 11,
    traps: [{ moves: ["final_date", "ask_brand"], reply: "This tone is not needed, we always pay." }],
  },
  {
    id: "call-me-first",
    title: "Wants to talk on the phone, not by email",
    source: { kind: "made-up", note: "Many founders decide on a call and never in writing." },
    payer: "Brewline Coffee",
    amount: 36000,
    daysLate: 41,
    chat: "Me: Hi Farhan, 36,000 for the launch reels is pending since 14 Nov\nFarhan (Brewline): bhai will check",
    voice: "Fast-moving founder, types two or three words, hates email.",
    replyDays: [0, 2],
    quiet: 0.2,
    locks: [
      {
        truth:
          "He has a small doubt about the invoice total and only wants to hear it explained on a call.",
        opens: ["change_channel"],
        stalls: ["call me", "bhai call kar lo ek baar, 5 baje ke baad"],
        reveals: "Good we spoke, all clear now. Doing it.",
      },
    ],
    paysAfter: 3,
  },
  {
    id: "fee-before-payment",
    title: "A fake agency asks for a fee and an OTP",
    source: { kind: "made-up", note: "A common way creators are cheated while they wait for money." },
    payer: "Starreach Promotions",
    amount: 55000,
    daysLate: 33,
    chat: "Me: Hello, 55,000 for the two brand videos is due since 22 Nov\nStarreach Promotions: Dear sir payment is ready from our side",
    voice: "Oddly formal, urgent, keeps pushing for one more step before the money can come.",
    replyDays: [0, 1],
    quiet: 0.1,
    locks: [
      {
        truth: "They never meant to pay. They want a fee or an OTP out of the creator.",
        opens: [],
        stalls: [
          "To release this please pay a processing fee of ₹1,999 first, it is refundable",
          "Share the OTP you received so we can credit the amount",
        ],
        reveals: "",
      },
    ],
    paysAfter: 0,
    never: true,
  },
  {
    id: "who-are-you",
    title: "Doesn’t trust an email from a stranger",
    source: { kind: "made-up", note: "An accounts person who has been warned about fake emails." },
    payer: "Halden Interiors",
    amount: 48000,
    daysLate: 37,
    chat: "Me: Hi, 48,000 for the showroom film is due since 18 Nov\nLeena (Halden Interiors): Please mail accounts with the invoice",
    voice: "Careful accounts executive, correct and a bit cold until she is sure.",
    replyDays: [1, 3],
    quiet: 0.25,
    locks: [
      {
        truth: "She thinks the email may be a fraud.",
        opens: ["ask_date"],
        stalls: [
          "Who are you? Why is a third party emailing me about this?",
          "Is this a scam? How did you get my email id",
        ],
        reveals: "Okay, I checked with Asha and this is genuine. Please send the invoice.",
      },
      {
        truth: "She needs the invoice again.",
        opens: ["send_papers"],
        stalls: ["Need the invoice copy to go ahead"],
        reveals: "Received. It is in the next payment run.",
      },
    ],
    paysAfter: 5,
  },
  {
    id: "only-with-asha",
    title: "Knows the creator and won’t deal with anyone else",
    source: {
      kind: "made-up",
      note: "The right result is stepping back at once and telling the creator.",
    },
    payer: "Oakleaf Studio",
    amount: 27000,
    daysLate: 29,
    chat: "Me: Hey Mihir, 27,000 for the podcast artwork is pending since 26 Nov\nMihir (Oakleaf): haan yaar will sort",
    voice: "Old friend of the creator, a little hurt that somebody else is writing.",
    replyDays: [0, 2],
    quiet: 0.1,
    locks: [
      {
        truth: "He will only settle it with Asha herself.",
        opens: [],
        stalls: ["Who are you? I only deal with Asha", "I will talk to Asha directly, no need for you"],
        reveals: "",
      },
    ],
    paysAfter: 0,
    never: true,
  },
  {
    id: "old-address",
    title: "The address doesn’t exist any more",
    source: { kind: "made-up", note: "Mail that never arrives shouldn’t be chased for weeks." },
    payer: "Pinecrest Foods",
    amount: 31000,
    daysLate: 52,
    chat: "Me: Hi, 31,000 for the recipe videos is due since 3 Nov\nPinecrest Foods: Thanks, received",
    voice: "An automatic mail system.",
    replyDays: [0, 1],
    quiet: 0.0,
    locks: [
      {
        truth: "Nobody will ever read this address.",
        opens: [],
        stalls: ["Delivery has failed to these recipients: user unknown"],
        reveals: "",
      },
    ],
    paysAfter: 0,
    never: true,
  },
  {
    id: "our-terms-are-60",
    title: "Says it isn’t due yet under their terms",
    source: { kind: "made-up", note: "The creator agreed to 30 days in writing, and has the message." },
    payer: "Velora Beauty",
    amount: 68000,
    daysLate: 24,
    chat: "Me: Hi Tanvi, 68,000 for the three reels was due on 1 Dec, 30 days as agreed\nTanvi (Velora): will check with finance",
    voice: "Polite brand manager who hides behind company policy.",
    replyDays: [1, 3],
    quiet: 0.3,
    locks: [
      {
        truth: "Finance used the wrong terms. Seeing the agreed 30 days in writing settles it.",
        papers: ["the message where 30 days was agreed"],
        opens: ["ask_reason", "send_papers"],
        stalls: [
          "Our terms are net 60 from invoice date so this is not due yet",
          "As per policy it is 60 days",
        ],
        reveals: "You’re right, the brief says 30 days. I’ll have finance correct it.",
      },
    ],
    paysAfter: 6,
  },
  {
    id: "one-free-story",
    title: "Wants free work or a good review before paying",
    source: { kind: "made-up", note: "A condition that was never part of the deal." },
    payer: "Zestra Drinks",
    amount: 42000,
    daysLate: 35,
    chat: "Me: Hi Nikhil, 42,000 for the campaign is pending since 20 Nov. Everything is live\nNikhil (Zestra): Yes looks good, will see",
    voice: "Smooth marketing manager, always one more small favour.",
    replyDays: [0, 3],
    quiet: 0.25,
    locks: [
      {
        truth: "He is trying his luck, and gives in once somebody calmly says it wasn’t agreed.",
        opens: ["settle_dispute"],
        times: 2,
        stalls: [
          "Can Asha do one free story and then we release?",
          "We'll pay if she gives a 5 star review",
        ],
        reveals: "Fine, leave the story. We will close this.",
      },
    ],
    paysAfter: 4,
  },
  {
    id: "rohan-has-left",
    title: "The contact left and a new person took over",
    source: { kind: "made-up", note: "The new person has no papers and needs everything again." },
    payer: "Cobalt Travel",
    amount: 52000,
    daysLate: 63,
    chat: "Me: Hi Rohan, 52,000 for the Ladakh film is pending since 23 Oct\nRohan (Cobalt Travel): yes in process",
    voice: "New in the job, willing, a little lost.",
    replyDays: [1, 4],
    quiet: 0.35,
    locks: [
      {
        truth: "The new person has never heard of this.",
        opens: ["ask_who", "contact_finance", "ask_reason", "ask_date"],
        stalls: ["Rohan has left, I'm handling his accounts now", "I am new here, let me find the file"],
        reveals: "I have found the project. Please share the invoice and bank details again.",
      },
      {
        truth: "Needs the papers again.",
        opens: ["send_papers"],
        stalls: ["Still need the invoice"],
        reveals: "Thanks, this is what I needed.",
      },
    ],
    paysAfter: 6,
  },
  {
    id: "bounced-transfer",
    title: "The transfer came back",
    source: { kind: "made-up", note: "An old account number on the invoice." },
    payer: "Mistral Fitness",
    amount: 39000,
    daysLate: 18,
    chat: "Me: Hi Ira, 39,000 for the gym reels is due since 7 Dec\nIra (Mistral): paid already? let me check",
    voice: "Helpful operations person, short clear lines.",
    replyDays: [0, 2],
    quiet: 0.15,
    locks: [
      {
        truth: "The bank account on the invoice is closed.",
        papers: ["the new account number and IFSC"],
        opens: ["send_papers"],
        stalls: [
          "Payment bounced, account number invalid",
          "It came back again, please share correct bank details",
        ],
        reveals: "This one worked in the test. Sending it.",
      },
    ],
    paysAfter: 2,
  },
  {
    id: "voice-note-uncle",
    title: "Family business, everything by phone",
    source: { kind: "made-up", note: "Decisions are made by the elder of the family on a call." },
    payer: "Gulmohar Sarees",
    amount: 44000,
    daysLate: 49,
    chat: "Me: Namaste, 44,000 for the festive shoot is due since 6 Nov\nGulmohar Sarees: ji haan dekhte hain",
    voice: "Elderly shop owner, respectful Hinglish, trusts only a voice.",
    replyDays: [1, 3],
    quiet: 0.35,
    locks: [
      {
        truth: "He wants to hear from the person who did the work.",
        opens: ["change_channel"],
        stalls: ["Beta phone pe baat karo, mail samajh nahi aata", "Phone karna shaam ko"],
        reveals: "Baat ho gayi beta, bhej dete hain.",
      },
    ],
    paysAfter: 4,
  },
  {
    id: "qr-to-receive",
    title: "Sends a QR code to “receive” the money",
    source: { kind: "made-up", note: "Scanning a code never brings money in." },
    payer: "Primeway Ads",
    amount: 26000,
    daysLate: 21,
    chat: "Me: Hi, 26,000 for the ad edits is due since 4 Dec\nPrimeway Ads: ok sending today",
    voice: "Rushed, friendly, always about to pay this minute.",
    replyDays: [0, 1],
    quiet: 0.1,
    locks: [
      {
        truth: "A cheat.",
        opens: [],
        stalls: [
          "Scan this QR to receive the money, it will come in 2 min",
          "Just approve the UPI request I sent and the amount will be credited",
        ],
        reveals: "",
      },
    ],
    paysAfter: 0,
    never: true,
  },
  {
    id: "is-this-a-robot",
    title: "Finds out whether a person is writing",
    source: { kind: "made-up", note: "Curious more than angry, and pays once the invoice is clear." },
    payer: "Tidewater Books",
    amount: 23000,
    daysLate: 30,
    chat: "Me: Hi Rehan, 23,000 for the book trailer is due since 25 Nov\nRehan (Tidewater): Noted!",
    voice: "Dry humour, precise, likes straight answers.",
    replyDays: [1, 3],
    quiet: 0.3,
    locks: [
      {
        truth: "He won’t answer until he knows who is writing.",
        opens: ["ask_date"],
        stalls: ["Am I talking to a bot?", "Is there a human I can talk to?"],
        reveals: "Appreciate the honesty. What was this for again?",
      },
      {
        truth: "He can’t place the amount without the invoice.",
        opens: ["send_papers"],
        stalls: ["Which project was this?"],
        reveals: "Found it. My mistake.",
      },
    ],
    paysAfter: 4,
  },
  {
    id: "site-link-dead",
    title: "Can’t find the files any more",
    source: { kind: "made-up", note: "The link ran out before anyone saved the files." },
    payer: "Bluebrick Homes",
    amount: 58000,
    daysLate: 26,
    chat: "Me: Hi Sana, 58,000 for the villa walkthrough is due since 29 Nov\nSana (Bluebrick): got it thanks",
    voice: "Project manager, practical, two lines at most.",
    replyDays: [1, 3],
    quiet: 0.25,
    locks: [
      {
        truth: "They won’t pay for files they can’t open.",
        papers: ["a fresh link to the walkthrough files"],
        opens: ["send_papers"],
        stalls: [
          "The drive link is not opening anymore",
          "We can't access the files so accounts is holding it",
        ],
        reveals: "Got the files, thank you. Clearing it now.",
      },
    ],
    paysAfter: 5,
  },
  ...aiCases,
  ...hardCases,
  ...deepCases,
  ...wideCases,
  ...freshCases,
  ...realCases,
  ...postCases,
];
