// The slug is also the workspace route. Bundle choices are navigation preferences,
// never a way to grant permissions or change an organisation's subscription.
export const categories = ["Money", "Agreements", "Client work", "Operations"] as const;
type Category = (typeof categories)[number];

function product<const S extends string>(
  slug: S,
  name: string,
  category: Category,
  description: string,
  steps: [string, string, string],
  next: string,
  why: string,
  mark: string,
) {
  return { slug, name, category, description, steps, next, why, mark, href: "/dashboard/" + slug };
}

export const products = [
  product(
    "collectant",
    "Collectant",
    "Money",
    "Recover overdue payments with a clear next step for each client.",
    [
      "Start with an unpaid amount and a chat, email or invoice.",
      "Check what’s blocking payment and review the next follow-up.",
      "Record credits as they reach your bank and keep any shortfall open.",
    ],
    "negotiator",
    "Use the last payment experience to set terms for repeat work.",
    "M26 9A11 11 0 1 0 26 23 M22 13A6 6 0 1 0 22 19 M17 16h10",
  ),
  product(
    "negotiator",
    "Negotiator",
    "Agreements",
    "Compare offers against the time, costs and rights a job requires.",
    [
      "Enter the proposed fee and deliverables.",
      "Estimate your return after hours and costs.",
      "Compare a revision before accepting new terms.",
    ],
    "reviewer",
    "Check what changed before agreeing to the final version.",
    "M5 22V9l14 14V10 M12 21V8l14 14V9",
  ),
  product(
    "reviewer",
    "Reviewer",
    "Agreements",
    "Check changes to fees, scope, usage rights and payment terms.",
    [
      "Record the original offer.",
      "Review the revised terms side by side.",
      "Confirm the version you agreed to.",
    ],
    "collectant",
    "Start tracking the balance from the confirmed fee.",
    "M16 4 27 10v12l-11 6-11-6V10Z M11 16l4 4 7-8",
  ),
  product(
    "invoices",
    "Invoices",
    "Money",
    "Bill clients and keep due dates and receipts together.",
    ["Choose a client.", "Add the work, taxes and due date.", "Share the invoice and record payments."],
    "collectant",
    "Chase the ones that are late.",
    "M7 26V6h18v20l-5-3-4 3-4-3Z M12 12h8 M12 17h5",
  ),
  product(
    "compliance",
    "Compliance",
    "Money",
    "Keep track of tax obligations and filing dates.",
    [
      "Check your compliance calendar.",
      "Review the relevant records.",
      "Prepare for upcoming deadlines.",
    ],
    "invoices",
    "Review the invoices behind your records.",
    "M16 4 26 8v8q0 7-10 12Q6 23 6 16V8Z M12 13h8 M12 18h8",
  ),
  product(
    "proposals",
    "Proposals",
    "Agreements",
    "Turn a brief into a priced scope clients can approve.",
    ["Outline the work.", "Set fees and milestones.", "Share your proposal for approval."],
    "contracts",
    "Put the accepted scope into a signed agreement.",
    "M4 15 27 5 17 28l-3-10Z M14 18 27 5",
  ),
  product(
    "contracts",
    "Contracts",
    "Agreements",
    "Prepare agreements and collect signatures from clients.",
    [
      "Choose a template or start fresh.",
      "Check the scope and terms.",
      "Send the agreement for signature.",
    ],
    "invoices",
    "Bill against the terms you agreed.",
    "M5 25h22 M8 20l1-5L21 4l5 5-12 11Z M18 7l5 5",
  ),
  product(
    "documents",
    "Documents",
    "Agreements",
    "Organise the documents you use from pitch to onboarding.",
    [
      "Find the stage of your project.",
      "Choose the right document.",
      "Prepare the next client handoff.",
    ],
    "templates",
    "Keep your most-used documents ready for the next project.",
    "M5 11V6h9l3 4h10v15H5Z M10 15h12 M10 20h7",
  ),
  product(
    "templates",
    "Templates",
    "Agreements",
    "Reuse your best documents for each new engagement.",
    ["Choose a document type.", "Review the starting text.", "Adapt the details for your client."],
    "proposals",
    "Turn a reusable outline into a specific offer.",
    "M6 6h20v20H6Z M6 13h20 M14 13v13",
  ),
  product(
    "clients",
    "Clients",
    "Client work",
    "Keep client contacts, projects and billing history in one place.",
    ["Create the client profile.", "Add contact details.", "Review work and balances by client."],
    "meetings",
    "Schedule a check-in with a client.",
    "M16 6a5 5 0 1 0 .01 0 M6 26a10 7 0 0 1 20 0 M23 7q6 4 1 9",
  ),
  product(
    "lead-forms",
    "Lead Forms",
    "Client work",
    "Capture new enquiries with a shareable form.",
    ["Choose the information to collect.", "Share your form.", "Review incoming enquiries."],
    "meetings",
    "Give promising leads a way to book time.",
    "M5 6h22l-9 12v7l-4 2v-9Z M10 11h12",
  ),
  product(
    "questionnaires",
    "Questionnaires",
    "Client work",
    "Gather a detailed brief before starting work.",
    ["Choose questions for the brief.", "Send them to your client.", "Review their answers."],
    "proposals",
    "Price the deliverables in the client’s brief.",
    "M7 6h18v20H7Z M13 12q3-5 6 0 1 3-3 5v1 M16 22h.1",
  ),
  product(
    "welcome",
    "Welcome Docs",
    "Client work",
    "Give new clients a guide to working with you.",
    ["Set expectations.", "Explain how to share assets and feedback.", "Send the guide to your client."],
    "portal",
    "Give clients one place to return to.",
    "M4 8q6-3 12 1 6-4 12-1v17q-6-3-12 1-6-4-12-1Z M16 9v17",
  ),
  product(
    "meetings",
    "Meetings",
    "Client work",
    "Share your availability and manage client bookings.",
    ["Set your working hours.", "Share a booking link.", "Review upcoming meetings."],
    "projects",
    "Organise the work you agreed on during the call.",
    "M6 8h20v18H6Z M6 14h20 M11 5v6 M21 5v6 M12 20h8",
  ),
  product(
    "portal",
    "Portal",
    "Client work",
    "Share client-facing work in a dedicated space.",
    ["Choose a client.", "Check what they can access.", "Share the portal with them."],
    "welcome",
    "Explain the first steps to a new client.",
    "M6 26V6h20v20 M11 26V11h10v15 M5 26h22 M17 18h.1",
  ),
  product(
    "projects",
    "Projects",
    "Operations",
    "Organise deliverables and track work for each client.",
    ["Start a client project.", "Break work into tasks.", "Track progress through delivery."],
    "time",
    "Compare time spent with the fee you quoted.",
    "M5 6h8v8H5Z M19 6h8v14h-8Z M5 20h8v6H5Z",
  ),
  product(
    "time",
    "Time",
    "Operations",
    "Record billable hours against client work.",
    ["Select a project.", "Track time or enter hours.", "Review billable work."],
    "invoices",
    "Turn billable hours into a client invoice.",
    "M16 7a10 10 0 1 0 .1 0 M13 4h6 M16 12v6l5 2 M24 10l3-3",
  ),
  product(
    "pulse",
    "Pulse",
    "Operations",
    "Review business performance across your workspace.",
    [
      "Choose a reporting period.",
      "Review activity and revenue.",
      "Identify work that needs attention.",
    ],
    "collectant",
    "Check which unpaid work is affecting cash flow.",
    "M4 17h6l4-11 5 20 4-9h5",
  ),
  product(
    "organizations",
    "Organizations",
    "Operations",
    "Manage separate teams and their workspaces.",
    ["Choose an organization.", "Review team membership.", "Manage access to shared work."],
    "projects",
    "Keep team delivery organised by project.",
    "M5 26V12h9v14 M14 26V5h12v21 M4 26h24 M19 11h2 M19 17h2",
  ),
] as const;
export type Product = (typeof products)[number];
export type Slug = Product["slug"];
/** Products that became part of another one. Saved menus may still name them. */
const merged: Record<string, Slug> = { collections: "collectant" };
export const currentSlugs = (ids: readonly unknown[]) => [
  ...new Set(ids.map((id) => (typeof id === "string" && Object.hasOwn(merged, id) ? merged[id] : id))),
];
export const lookup = (slug: string) => products.find((p) => p.slug === slug);
export const bundles: { name: string; ids: Slug[] }[] = [
  { name: "Get paid", ids: ["collectant", "invoices"] },
  { name: "Creator deals", ids: ["collectant", "negotiator", "reviewer"] },
  { name: "Client delivery", ids: ["clients", "projects", "time", "invoices", "collectant"] },
];
/**
 * What one product already passes to another. List only handovers the app really
 * does today, because the menu builder and Home repeat these lines to people.
 */
export const handovers: { from: Slug; to: Slug; line: string }[] = [
  { from: "lead-forms", to: "clients", line: "A new enquiry is saved as a client." },
  { from: "clients", to: "proposals", line: "Start a proposal with the client filled in." },
  { from: "clients", to: "contracts", line: "Start an agreement with the client filled in." },
  { from: "clients", to: "invoices", line: "Start an invoice with the client filled in." },
  { from: "clients", to: "collectant", line: "Track a late payment with the client filled in." },
  { from: "proposals", to: "contracts", line: "Turn an accepted proposal into an agreement." },
  { from: "proposals", to: "projects", line: "Turn an accepted proposal into a project." },
  { from: "contracts", to: "invoices", line: "Turn a signed agreement into an invoice." },
  { from: "contracts", to: "welcome", line: "Send a welcome guide once it’s signed." },
  { from: "projects", to: "invoices", line: "Bill the project’s client without picking them again." },
  { from: "time", to: "invoices", line: "Add the hours you haven’t billed to an invoice." },
  { from: "invoices", to: "collectant", line: "Late invoices show up in Collectant by themselves." },
  { from: "negotiator", to: "reviewer", line: "Compare the revised terms with the same offer." },
  { from: "negotiator", to: "collectant", line: "Track the balance from the fee you confirmed." },
];

/**
 * Up to three products worth adding next: ones that already pass work to or from
 * what someone has, then the rest of a set they've started.
 */
export function suggestionsFor(chosen: readonly Slug[], limit = 3): { slug: Slug; why: string }[] {
  const found = new Map<Slug, string>();
  const offer = (slug: Slug, why: string) => {
    if (!chosen.includes(slug) && !found.has(slug)) found.set(slug, why);
  };
  for (const slug of chosen) {
    const product = lookup(slug)!;
    offer(lookup(product.next)!.slug, product.why);
  }
  for (const { from, to, line } of handovers)
    if (chosen.includes(from) !== chosen.includes(to)) offer(chosen.includes(from) ? to : from, line);
  for (const { ids } of bundles)
    if (ids.some((id) => chosen.includes(id))) for (const id of ids) offer(id, lookup(id)!.description);
  return [...found].slice(0, limit).map(([slug, why]) => ({ slug, why }));
}

/** The handovers that work between the products someone has chosen. */
export function handoversFor(chosen: readonly Slug[]) {
  return handovers.filter((h) => chosen.includes(h.from) && chosen.includes(h.to));
}

/**
 * The product to suggest after this one. Follows the catalogue's own order until
 * it reaches one the person has, so a bundle leads around itself first.
 */
export function nextProduct(from: Product, chosen: readonly Slug[] | null) {
  const seen = new Set<string>([from.slug]);
  let step: Product = from;
  while (chosen) {
    const next = lookup(step.next)!;
    if (seen.has(next.slug)) break;
    if (chosen.includes(next.slug)) return { product: next, why: step.why, added: true };
    seen.add(next.slug);
    step = next;
  }
  // Nothing further along, so point at one it already shares work with.
  const link = handoversFor(chosen ?? []).find((h) => h.from === from.slug || h.to === from.slug);
  if (link)
    return {
      product: lookup(link.from === from.slug ? link.to : link.from)!,
      why: link.line,
      added: true,
    };
  return { product: lookup(from.next)!, why: from.why, added: !chosen };
}
export function savedProducts(raw: string | null): Slug[] | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value)) {
      const ids = currentSlugs(value);
      return products.filter((p) => ids.includes(p.slug)).map((p) => p.slug);
    }
  } catch {
    /* Ignore unreadable browser preferences. */
  }
  return null;
}
