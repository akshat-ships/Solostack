"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { accountantCanOpen } from "@/features/organizations/accountant-access";
import { CrewFace, type CrewPose } from "../crew/crew";
import { LiveCrew } from "../crew/live-crew";
import { lookup, nextProduct, type Product, type Slug } from "./catalog";
import { ProductGlyph } from "./mark";
import { useBundle } from "./preferences";
import { useBundleScope } from "./workspace-menu";

export const categoryTint: Record<Product["category"], string> = {
  Money: "bg-crew-collectant-tint",
  Agreements: "bg-crew-reviewer-tint",
  "Client work": "bg-crew-ivo-tint",
  Operations: "bg-category-operations-tint",
};

/** The product's icon on its category colour, as used at the top of every product. */
export function ProductTile({ product, className }: { product: Product; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-lg",
        categoryTint[product.category],
        className,
      )}
    >
      <ProductGlyph product={product} />
    </span>
  );
}

type Tab = [title: string, href: string];
// Only pages that exist. The first one is the product's own list.
const tabs: Partial<Record<Slug, Tab[]>> = {
  invoices: [
    ["All invoices", "/dashboard/invoices"],
    ["New invoice", "/dashboard/invoices/new"],
    ["Repeating", "/dashboard/invoices/recurring"],
    ["Tax deducted", "/dashboard/invoices/tds"],
    ["Your tax details", "/dashboard/settings/company"],
  ],
  collectant: [
    ["Cases", "/dashboard/collectant"],
    ["Invoices you sent", "/dashboard/collectant/invoices"],
    ["Bank matches", "/dashboard/collectant/bank"],
  ],
  compliance: [
    ["This year", "/dashboard/compliance"],
    ["Tax deducted", "/dashboard/invoices/tds"],
    ["Paid in products", "/dashboard/compliance/barter"],
  ],
  proposals: [
    ["All proposals", "/dashboard/proposals"],
    ["New proposal", "/dashboard/proposals/new"],
  ],
  contracts: [
    ["All agreements", "/dashboard/contracts"],
    ["Build", "/dashboard/contracts/new"],
    ["Templates", "/dashboard/templates"],
  ],
  clients: [
    ["People you work with", "/dashboard/clients"],
    ["New enquiries", "/dashboard/lead-forms"],
  ],
  questionnaires: [
    ["All briefs", "/dashboard/questionnaires"],
    ["New question set", "/dashboard/questionnaires/new"],
  ],
  welcome: [
    ["All guides", "/dashboard/welcome"],
    ["New guide", "/dashboard/welcome/new"],
  ],
  meetings: [
    ["Your calls", "/dashboard/meetings"],
    ["Your hours", "/dashboard/meetings/availability"],
  ],
  organizations: [
    ["Your workspaces", "/dashboard/organizations"],
    ["New workspace", "/dashboard/organizations/new"],
  ],
};

const tips: Partial<Record<Slug, { pose: CrewPose; line: string; link?: Tab }>> = {
  invoices: {
    pose: "collectant-ask",
    line: "If a client goes quiet, I can help you find out what’s holding up the payment.",
    link: ["Open Collectant", "/dashboard/collectant"],
  },
  compliance: {
    pose: "ivo-point",
    line: "A brand sent you a product instead of money? Note its value while you remember it.",
    link: ["Add it", "/dashboard/compliance/barter"],
  },
  proposals: {
    pose: "ivo-paper",
    line: "Say what’s included, how many rounds of changes, and when you’ll be paid.",
  },
  documents: {
    pose: "ivo-paper",
    line: "Start at whichever stage you’re in. You don’t need all of them for every job.",
  },
  contracts: {
    pose: "reviewer-work",
    line: "Client sent back different terms? I’ll show you what changed.",
    link: ["Open Reviewer", "/dashboard/reviewer"],
  },
  templates: { pose: "ivo-think", line: "Typed the same thing twice? Save it here and reuse it." },
  clients: {
    pose: "ivo-point",
    line: "Save who handles payments, not just who hired you. It helps when money is late.",
  },
  "lead-forms": {
    pose: "ivo-think",
    line: "Ask only what you’d act on. Shorter forms are easier to finish.",
  },
  questionnaires: {
    pose: "ivo-paper",
    line: "Ask who signs off the work. It saves a round of changes later.",
  },
  welcome: {
    pose: "ivo-wave",
    line: "Tell clients how to send feedback before the first draft goes out.",
  },
  meetings: {
    pose: "ivo-point",
    line: "Write down what you agreed right after a call, while you both remember it.",
  },
  portal: {
    pose: "ivo-wave",
    line: "Give access only to people who need it. You can remove anyone later.",
  },
  projects: {
    pose: "reviewer-work",
    line: "Asked for an extra round? Check what your agreement says first.",
    link: ["Open Contracts", "/dashboard/contracts"],
  },
  time: { pose: "ivo-think", line: "Track the emails and calls too. That’s often where the hours go." },
  pulse: {
    pose: "collectant-ask",
    line: "A slow month is sometimes just late payments. Check what’s still owed.",
    link: ["Open Collectant", "/dashboard/collectant"],
  },
  organizations: {
    pose: "ivo-point",
    line: "Keep separate businesses apart, so their clients and invoices never mix.",
  },
};

const pill =
  "inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=page]:bg-secondary aria-[current=page]:text-foreground";

const agents = ["collectant", "negotiator", "reviewer"];

/** Names the product you are in, links its pages, and closes each list with a tip and the next product. */
export function ProductFrame({
  children,
  accountant = false,
  at,
}: {
  children: React.ReactNode;
  accountant?: boolean;
  /** Overrides the address, for the development preview. */
  at?: string;
}) {
  const current = usePathname();
  const { ids } = useBundle(useBundleScope() ?? "none");
  const path = at ?? current;
  const [, area, slug = ""] = path.split("/");
  // The agents draw their own header, except on Collectant’s invoice pages.
  const chasing = path.startsWith("/dashboard/collectant/");
  const product = area === "dashboard" && (chasing || !agents.includes(slug)) ? lookup(slug) : undefined;
  if (!product) return children;
  const pages = (tabs[product.slug] ?? []).filter(([, href]) => !accountant || accountantCanOpen(href));
  const home = path === product.href;
  const tip = tips[product.slug];
  const next = nextProduct(product, ids);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link
          href={accountant ? (pages[0]?.[1] ?? product.href) : product.href}
          className="flex min-h-11 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {chasing ? <CrewFace who="collectant" /> : <ProductTile product={product} />}
          <span className="leading-tight">
            <span className="block font-display text-lg font-bold tracking-tight">{product.name}</span>
            <span className="block text-xs text-muted-foreground">by Stackivo</span>
          </span>
        </Link>
        {pages.length > 1 && (
          <nav aria-label={product.name} className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1">
            {pages.map(([title, href]) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? "page" : undefined}
                className={pill}
              >
                {title}
              </Link>
            ))}
          </nav>
        )}
      </div>
      {children}
      {home && !accountant && tip && (
        <div className="grid gap-4 md:grid-cols-2">
          <div
            className={cn(
              "flex items-center gap-4 rounded-2xl border p-4",
              tip.pose.startsWith("collectant")
                ? "bg-crew-collectant-panel"
                : tip.pose.startsWith("reviewer")
                  ? "bg-crew-reviewer-panel"
                  : "bg-card",
            )}
          >
            <LiveCrew pose={tip.pose} className="h-20 w-24" />
            <div className="space-y-2">
              <p className="font-medium">{tip.line}</p>
              {tip.link && (
                <Link
                  href={tip.link[1]}
                  className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-info-strong hover:underline"
                >
                  {tip.link[0]} <ArrowRight className="size-4" />
                </Link>
              )}
            </div>
          </div>
          <Link
            href={next.product.href}
            className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ProductTile product={next.product} />
            <span className="flex-1">
              <span className="block font-semibold">
                {next.added ? "Next: " : "Try "}
                {next.product.name}
              </span>
              <span className="block text-sm text-muted-foreground">{next.why}</span>
            </span>
            <ArrowRight className="size-4 shrink-0" />
          </Link>
        </div>
      )}
    </div>
  );
}
