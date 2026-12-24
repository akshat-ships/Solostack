import type { Slug } from "./catalog";

// Words and made-up samples for the public website. Facts about what each
// product does stay in the catalogue.
export const agents = {
  collectant: {
    title: "Get paid without the awkward part",
    lead: "For invoices that are late, disputed or refused. Bring one from anywhere, even a chat.",
    line: "Works out why a payment is stuck and what to say.",
    sample: ["Your balance", "₹15,000", "Aster House, 11 days late"],
    steps: [
      ["Bring it in", "Paste a chat, an email or an invoice."],
      ["See the blocker", "Approval, dispute, missing PO, or simply no."],
      ["Say yes to one message", "Then send it yourself, in your own words."],
      ["Confirm the credit", "Part payments count. The rest stays open."],
    ],
    questions: [
      ["Does it message my client for me?", "No. It drafts, you approve, you send."],
      [
        "What if they refuse?",
        "It gathers your proof and shows the options. It can’t force anyone to pay.",
      ],
      ["Do I need to use Stackivo invoices?", "No. Any amount someone owes you works."],
    ],
  },
  negotiator: {
    title: "Know your number before you answer",
    lead: "For brand deals, retainers and one-off jobs. Works out what the offer is really worth.",
    line: "Knows your floor before you answer an offer.",
    sample: ["Your floor", "₹57,000", "Saffron offered ₹40,000"],
    steps: [
      ["Paste the offer", "Fee, deliverables, usage and dates."],
      ["Add your hours and costs", "See what the job leaves you with."],
      ["Pick a counter", "Move the fee, the scope or the terms."],
      ["Send it yourself", "A short message, ready to copy."],
    ],
    questions: [
      ["Where does the floor come from?", "Your hourly rate, your costs and the rights they want."],
      ["Will it talk to the brand?", "No. You do the talking, with better numbers."],
      ["Does it know market rates?", "Not yet. It works from your own numbers."],
    ],
  },
  reviewer: {
    title: "See what they changed",
    lead: "For revised briefs, new versions and terms that moved overnight.",
    line: "Shows what changed in the terms, and who it favours.",
    sample: ["Changes found", "3", "Two of them against you"],
    steps: [
      ["Add the first version", "What you agreed to at the start."],
      ["Add the new one", "Side by side, in plain words."],
      ["Decide on each change", "Accept it, push back or ask."],
      ["Keep the final version", "One record of what you both agreed."],
    ],
    questions: [
      ["Is this legal advice?", "No. For anything serious, ask a lawyer."],
      ["What does it check?", "Fees, scope, usage, payment and ending early."],
      ["Can I use it on a chat?", "Yes. Paste the terms as they were written."],
    ],
  },
} as const;
export type Agent = keyof typeof agents;
export const isAgent = (slug: string): slug is Agent => Object.hasOwn(agents, slug);

type Item = { title: string; who: string; rows: [string, string, string][] };
export const items: Record<Exclude<Slug, Agent>, Item> = {
  invoices: {
    title: "Invoices that look like you, paid to you",
    who: "For anyone still sending a Word file.",
    rows: [
      ["Aster House", "₹35,000", "Part paid"],
      ["Mint & Co", "₹18,000", "Paid"],
      ["Cedar Audio", "₹64,000", "Draft"],
    ],
  },
  documents: {
    title: "Every document, where you’d look for it",
    who: "For folders called “final final 2”.",
    rows: [
      ["Brief", "Bay Press", "Answered"],
      ["Proposal", "Saffron Agency", "Accepted"],
      ["Agreement", "Cedar Audio", "Waiting to be signed"],
    ],
  },
  clients: {
    title: "Remember everything about everyone",
    who: "For clients spread over four apps.",
    rows: [
      ["Aster House", "Pays in parts", "₹15,000 due"],
      ["Mint & Co", "Pays in 4 days", "All paid"],
    ],
  },
  pulse: {
    title: "How are you doing? Honestly.",
    who: "For a monthly look that takes a minute.",
    rows: [
      ["In your bank", "December", "₹38,000"],
      ["Still owed", "5 clients", "₹1,06,800"],
    ],
  },
  organizations: {
    title: "Bring people in, on your terms",
    who: "For small studios with an editor and an accountant.",
    rows: [
      ["Dev", "Editor", "Projects only"],
      ["Anya", "Accountant", "View invoices"],
    ],
  },
};
