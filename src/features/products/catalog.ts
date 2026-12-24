// The slug is also the workspace route. Bundle choices are navigation preferences,
// never a way to grant permissions or change an organisation's subscription.
/** Decides a product's colour. */
export type Category = "Money" | "Agreements" | "Client work" | "Operations";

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
    "Billing & GST",
    "Money",
    "Bill clients and keep your tax records ready.",
    [
      "Choose a client and add the work.",
      "Share the invoice and record payments.",
      "Keep tax deducted and filing dates in the same place.",
    ],
    "collectant",
    "Chase the ones that are late.",
    "M7 26V6h18v20l-5-3-4 3-4-3Z M12 12h8 M12 17h5",
  ),
  product(
    "documents",
    "Proposals & Contracts",
    "Agreements",
    "Every document from the first enquiry to the welcome guide.",
    [
      "Collect the enquiry and the brief.",
      "Send the proposal and get the agreement signed.",
      "Welcome the client and save what you’ll reuse.",
    ],
    "clients",
    "Keep the client, the job and the calls together.",
    "M5 11V6h9l3 4h10v15H5Z M10 15h12 M10 20h7",
  ),
  product(
    "clients",
    "Client Manager",
    "Client work",
    "Run each client in one place, from the first call to the last file.",
    [
      "Add a client.",
      "Plan the job, book calls and log your hours.",
      "Share a portal where they can find everything.",
    ],
    "documents",
    "Send this client a proposal or an agreement.",
    "M16 6a5 5 0 1 0 .01 0 M6 26a10 7 0 0 1 20 0 M23 7q6 4 1 9",
  ),
  product(
    "pulse",
    "Business Pulse",
    "Operations",
    "See how your business is really doing.",
    [
      "Choose a reporting period.",
      "Review activity and revenue.",
      "Find the work that needs attention.",
    ],
    "collectant",
    "Check which unpaid work is affecting cash flow.",
    "M4 17h6l4-11 5 20 4-9h5",
  ),
  product(
    "organizations",
    "Team Manager",
    "Operations",
    "Bring your team in and decide what each person can do.",
    [
      "Invite the people you work with.",
      "Give each one a role.",
      "Keep separate businesses in separate workspaces.",
    ],
    "clients",
    "Give the team one place for every client and job.",
    "M5 26V12h9v14 M14 26V5h12v21 M4 26h24 M19 11h2 M19 17h2",
  ),
] as const;
export type Product = (typeof products)[number];
export type Slug = Product["slug"];

function tool<const S extends string>(
  slug: S,
  name: string,
  within: Slug,
  description: string,
  mark: string,
) {
  const { category } = products.find((p) => p.slug === within)!;
  return { slug, name, within, category, description, mark, href: "/dashboard/" + slug };
}
/** The tools inside a product. Each keeps its own address, but is never added on its own. */
export const tools = [
  tool(
    "compliance",
    "Compliance",
    "invoices",
    "Tax obligations and filing dates.",
    "M16 4 26 8v8q0 7-10 12Q6 23 6 16V8Z M12 13h8 M12 18h8",
  ),
  tool(
    "lead-forms",
    "Lead Forms",
    "documents",
    "A form that turns enquiries into clients.",
    "M5 6h22l-9 12v7l-4 2v-9Z M10 11h12",
  ),
  tool(
    "questionnaires",
    "Questionnaires",
    "documents",
    "A detailed brief before you start.",
    "M7 6h18v20H7Z M13 12q3-5 6 0 1 3-3 5v1 M16 22h.1",
  ),
  tool(
    "proposals",
    "Proposals",
    "documents",
    "A priced scope clients can approve.",
    "M4 15 27 5 17 28l-3-10Z M14 18 27 5",
  ),
  tool(
    "contracts",
    "Contracts",
    "documents",
    "Agreements clients can sign.",
    "M5 25h22 M8 20l1-5L21 4l5 5-12 11Z M18 7l5 5",
  ),
  tool(
    "welcome",
    "Welcome Docs",
    "documents",
    "A guide to working with you.",
    "M4 8q6-3 12 1 6-4 12-1v17q-6-3-12 1-6-4-12-1Z M16 9v17",
  ),
  tool(
    "templates",
    "Templates",
    "documents",
    "Your best documents, ready to reuse.",
    "M6 6h20v20H6Z M6 13h20 M14 13v13",
  ),
  tool(
    "projects",
    "Projects",
    "clients",
    "Deliverables and progress for each job.",
    "M5 6h8v8H5Z M19 6h8v14h-8Z M5 20h8v6H5Z",
  ),
  tool(
    "time",
    "Time",
    "clients",
    "Billable hours for each job.",
    "M16 7a10 10 0 1 0 .1 0 M13 4h6 M16 12v6l5 2 M24 10l3-3",
  ),
  tool(
    "meetings",
    "Meetings",
    "clients",
    "A booking link and your upcoming calls.",
    "M6 8h20v18H6Z M6 14h20 M11 5v6 M21 5v6 M12 20h8",
  ),
  tool(
    "portal",
    "Portal",
    "clients",
    "One link where a client finds everything.",
    "M6 26V6h20v20 M11 26V11h10v15 M5 26h22 M17 18h.1",
  ),
] as const;
export type Tool = (typeof tools)[number];
/** What an icon or a row needs, for a product or a tool. */
export type Entry = Pick<Product | Tool, "slug" | "name" | "category" | "description" | "mark" | "href">;

export const lookup = (slug: string) => products.find((p) => p.slug === slug);
export const entry = (slug: string): Entry | undefined =>
  lookup(slug) ?? tools.find((t) => t.slug === slug);
export const toolsIn = (slug: Slug) => tools.filter((t) => t.within === slug);
/** The product a slug belongs to, including slugs that became part of another product. */
export function productOf(slug: string): Product | undefined {
  const within = tools.find((t) => t.slug === slug)?.within;
  return lookup(within ?? (slug === "collections" || slug === "deals" ? "collectant" : slug));
}
/** Saved menus may still name a product that is now a tool inside another one. */
export const currentSlugs = (ids: readonly unknown[]) => [
  ...new Set(ids.map((id) => (typeof id === "string" ? (productOf(id)?.slug ?? id) : id))),
];
/** The products named in a "set" link. People choose their own, so any mix of real products is fine. */
export function chosenSet(value: string | undefined): Slug[] | undefined {
  const ids = value?.replace(/%2c/gi, ",").split(",") ?? [];
  const known = ids.flatMap((id) => lookup(id)?.slug ?? []);
  return known.length && known.length === ids.length && new Set(ids).size === ids.length ? known : undefined;
}
/**
 * What one product already passes to another. List only handovers the app really
 * does today, because the menu builder and Home repeat these lines to people.
 */
export const handovers: { from: Slug; to: Slug; line: string }[] = [
  {
    from: "documents",
    to: "clients",
    line: "Enquiries become clients, and accepted proposals become projects.",
  },
  {
    from: "clients",
    to: "documents",
    line: "Start a proposal or an agreement with the client filled in.",
  },
  { from: "clients", to: "invoices", line: "Bill a client, a project or your unbilled hours." },
  { from: "clients", to: "collectant", line: "Track a late payment with the client filled in." },
  { from: "documents", to: "invoices", line: "Turn a signed agreement into an invoice." },
  { from: "invoices", to: "collectant", line: "Late invoices show up in Collectant by themselves." },
  { from: "negotiator", to: "reviewer", line: "Compare the revised terms with the same offer." },
  { from: "negotiator", to: "collectant", line: "Track the balance from the fee you confirmed." },
];

/**
 * Up to three products worth adding next: ones that already pass work to or from
 * what someone has, then anything else they don't have yet.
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
  if (chosen.length) for (const p of products) offer(p.slug, p.description);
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
