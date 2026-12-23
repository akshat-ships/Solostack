import { products, type Product, type Slug } from "./catalog";
import type { CrewPose } from "@/features/crew/crew";

// Words and made-up samples for the public website. Facts about what each
// product does stay in the catalogue.
type Category = Product["category"];

export const parts: {
  slug: string;
  name: Category;
  title: string;
  when: string;
  lead: string;
  flow: [string, Slug][];
  tip: string;
  cta: string;
  start: Slug;
  pose: CrewPose;
}[] = [
  {
    slug: "money",
    name: "Money",
    title: "Get paid for work you’ve done",
    when: "Start here if someone owes you.",
    lead: "Four products that bill it, chase it and know when it lands.",
    flow: [
      ["Send it", "invoices"],
      ["Spot it’s late", "collections"],
      ["Find out why", "collectant"],
      ["Keep the records", "compliance"],
    ],
    tip: "Someone owes you now? Go straight to Collectant. You don’t need the other three.",
    cta: "Start with one unpaid job",
    start: "collectant",
    pose: "collectant-work",
  },
  {
    slug: "agreements",
    name: "Agreements",
    title: "Agree it properly first",
    when: "Start here if you have an offer or a contract.",
    lead: "Six products for the part before the work, where most trouble starts.",
    flow: [
      ["Know your price", "negotiator"],
      ["Make the offer", "proposals"],
      ["Check what changed", "reviewer"],
      ["Sign it", "contracts"],
    ],
    tip: "Got an offer waiting? Negotiator will tell you what it’s worth to you.",
    cta: "Check an offer",
    start: "negotiator",
    pose: "negotiator-work",
  },
  {
    slug: "client-work",
    name: "Client work",
    title: "Look organised to every client",
    when: "Start here if enquiries and files are everywhere.",
    lead: "Six products that make a one-person business feel like a studio.",
    flow: [
      ["Catch the enquiry", "lead-forms"],
      ["Meet them", "meetings"],
      ["Get the brief", "questionnaires"],
      ["Give them one place", "portal"],
    ],
    tip: "Clients scattered across chats? Start by putting them in one list.",
    cta: "Set up my clients",
    start: "clients",
    pose: "ivo-wave",
  },
  {
    slug: "operations",
    name: "Operations",
    title: "Know where work stands",
    when: "Start here if you run several jobs or a small team.",
    lead: "Four products for when there’s more than one job on the go.",
    flow: [
      ["Plan the job", "projects"],
      ["Count the hours", "time"],
      ["Bring people in", "organizations"],
      ["See how it went", "pulse"],
    ],
    tip: "Not sure a job pays? Put it on the board and start the clock.",
    cta: "Plan my first job",
    start: "projects",
    pose: "ivo-point",
  },
];
export const inPart = (category: Category) => products.filter((p) => p.category === category);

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
  collections: {
    title: "See what’s late before it’s a problem",
    who: "For people with more than a few invoices out.",
    rows: [
      ["Up to a week", "₹36,800", "2 clients"],
      ["One to two weeks", "₹65,000", "2 clients"],
      ["Over two weeks", "₹5,000", "1 client"],
    ],
  },
  compliance: {
    title: "Tax dates, without the panic",
    who: "For freelancers in India who’d rather not think about it.",
    rows: [
      ["Certificate from Pine Studio", "31 Jan", "Ask them"],
      ["Year closes", "31 Mar", "1 to add"],
    ],
  },
  proposals: {
    title: "Say yes to the price together",
    who: "For jobs where the scope keeps moving.",
    rows: [
      ["Two reels", "₹46,000", "Included"],
      ["Six months of usage", "₹11,000", "Included"],
      ["Raw footage", "₹8,000", "Optional"],
    ],
  },
  contracts: {
    title: "Get it in writing, kindly",
    who: "For every job where “we’ll sort it later” didn’t work.",
    rows: [
      ["Scope", "8 episodes", "Agreed"],
      ["Usage", "12 months", "Agreed"],
      ["Signature", "Cedar Audio", "Waiting"],
    ],
  },
  documents: {
    title: "Every document, where you’d look for it",
    who: "For folders called “final final 2”.",
    rows: [
      ["Brand pack", "Aster House", "Shared"],
      ["Brief", "Saffron Agency", "Private"],
    ],
  },
  templates: {
    title: "Write it once. Use it for years.",
    who: "For emails and terms you retype every month.",
    rows: [
      ["Podcast agreement", "Contract", "Used 4 times"],
      ["Reel package", "Proposal", "Used 6 times"],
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
  "lead-forms": {
    title: "Turn “hey, are you free?” into a brief",
    who: "For people who get enquiries in DMs.",
    rows: [
      ["What do you need?", "Short answer", "Required"],
      ["Your budget", "Choice", "Required"],
    ],
  },
  questionnaires: {
    title: "Ask once. Start with a clear brief.",
    who: "For work that depends on the details.",
    rows: [
      ["Who is it for?", "Answered", "Bay Press"],
      ["Three references", "Answered", "Bay Press"],
    ],
  },
  welcome: {
    title: "Set the tone on day one",
    who: "For new clients who don’t know how you work yet.",
    rows: [
      ["How we’ll talk", "Section 1", "Read"],
      ["Changes and rounds", "Section 2", "Read"],
    ],
  },
  meetings: {
    title: "Let them pick a time you’re free",
    who: "For the “does Tuesday work?” thread.",
    rows: [
      ["Mon 21", "11:00", "Cedar Audio"],
      ["Wed 23", "14:00", "Saffron Agency"],
    ],
  },
  portal: {
    title: "One link for the whole job",
    who: "For clients who ask where the file is.",
    rows: [
      ["Files", "4", "2 final"],
      ["Invoices", "1", "₹15,000 due"],
    ],
  },
  projects: {
    title: "See every job and what it’s worth",
    who: "For when three jobs become six.",
    rows: [
      ["January reels", "1 of 3", "₹18,000"],
      ["Editorial package", "4 of 5", "₹50,000"],
    ],
  },
  time: {
    title: "Find out what a job really pays",
    who: "For fixed fees that quietly shrink.",
    rows: [
      ["Editorial package", "32 hours", "₹1,563 an hour"],
      ["Your usual", "Your own rate", "₹1,800 an hour"],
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
