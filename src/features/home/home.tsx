import type { ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tilt } from "@/components/shared/tilt";
import type { NavPersona } from "@/constants/navigation";
import type { CrewPose } from "../crew/crew";
import { LiveCrew } from "../crew/live-crew";
import { cn } from "@/lib/utils";
import { lookup, suggestionsFor, type Slug } from "../products/catalog";
import { ProductMark } from "../products/mark";
import { money } from "../deals/model";
import { shortDate } from "../deals/dates";
import { formatBriefAmount, type BriefItem, type MoneyBrief } from "../ai-workflows/money-brief";
import { dealHref, type HomeCases } from "./cases";
import { AskIvo, BriefButton, IfChosen, YourProducts } from "./interactive";

const card = "min-w-0 rounded-2xl border bg-card p-5 sm:px-6";
const h2 = "font-semibold";
const textLink =
  "inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-info-strong hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const count = (n: number, one: string, many: string) => n + " " + (n === 1 ? one : many);
const caseHref = (id: string) => dealHref("collectant", id);

/** Which product each kind of money item belongs to. */
const briefProduct: Record<BriefItem["kind"], Slug> = {
  claim: "collectant",
  milestone: "projects",
  msme: "compliance",
  overdue: "collectant",
  due_today: "invoices",
  gst_return: "compliance",
  gst_frequency: "compliance",
  doc_errors: "invoices",
  credit_cutoff: "compliance",
  tds: "compliance",
};

export function HomeHeader({ title, line }: { title: string; line: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <header>
        <h1 className="page-title">{title}</h1>
        <p className="mt-1 text-muted-foreground">{line}</p>
      </header>
      <AskIvo />
    </div>
  );
}

export function greeting(name: string, now = new Date()) {
  const zone = { timeZone: "Asia/Kolkata" } as const;
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { ...zone, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  const part = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  return {
    title: part + ", " + name,
    line:
      new Intl.DateTimeFormat("en-IN", {
        ...zone,
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(now) + ".",
  };
}

function Row({
  slug,
  title,
  amount,
  detail,
  children,
}: {
  slug: Slug;
  title: string;
  amount?: string | null;
  detail: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      <div className="flex min-w-0 flex-[1_1_16rem] gap-3.5">
        <ProductMark product={lookup(slug)!} small />
        <div className="min-w-0 flex-1">
          <p className="flex justify-between gap-3 font-semibold">
            <span>{title}</span>
            {amount && <span className="shrink-0 tabular-nums">{amount}</span>}
          </p>
          <p className="text-sm text-muted-foreground">{detail}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 max-sm:pl-14 sm:min-w-36 sm:justify-end">{children}</div>
    </li>
  );
}

function Go({ href, children }: { href: string; children: string }) {
  return (
    <Button asChild variant="outline" className="px-4">
      <Link href={href}>{children}</Link>
    </Button>
  );
}

function NeedsYou({
  cases,
  brief,
  readOnly,
}: {
  cases: HomeCases | null;
  brief: MoneyBrief | null;
  readOnly: boolean;
}) {
  const rows = [
    ...(brief?.items ?? []).map((item) => (
      <Row
        key={item.id}
        slug={briefProduct[item.kind]}
        title={item.title}
        amount={item.amount && formatBriefAmount(item.amount.value, item.amount.currency)}
        detail={item.detail}
      >
        <BriefButton action={item.primary} readOnly={readOnly} />
        {item.secondary && <BriefButton action={item.secondary} readOnly={readOnly} quiet />}
      </Row>
    )),
    ...(cases?.move ?? []).map((c) => (
      <Row
        key={c.id}
        slug="collectant"
        title={c.payer}
        amount={c.amount}
        detail={c.name + ". " + c.line}
      >
        <Go href={caseHref(c.id)}>{c.cta}</Go>
      </Row>
    )),
    ...(cases?.revisions ?? []).map((o) => (
      <Row
        key={o.id}
        slug="reviewer"
        title={o.payer}
        amount={o.amount}
        detail={"Revised terms for " + o.name + "."}
      >
        <Go href={dealHref("reviewer", o.id)}>Compare</Go>
      </Row>
    )),
    ...(cases?.offers ?? []).map((o) => (
      <Row
        key={o.id}
        slug="negotiator"
        title={o.payer}
        amount={o.amount}
        detail={o.name + ". " + o.title + "."}
      >
        <Go href={dealHref("negotiator", o.id)}>Check offer</Go>
      </Row>
    )),
  ];
  const missing = [!brief && "invoices", !cases && "Collectant cases"].filter(Boolean).join(" or ");
  const more = rows.length - 6;
  return (
    <section aria-labelledby="home-needs" className={card}>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 id="home-needs" className={h2}>
          Needs you
        </h2>
        {rows.length > 0 && <span className="text-sm text-muted-foreground">{rows.length} open</span>}
      </div>
      {(missing || cases?.incomplete) && (
        <p
          role="status"
          className="mt-2 rounded-lg bg-warning-subtle px-3 py-2 text-sm text-warning-strong"
        >
          {missing
            ? "I couldn’t check your " + missing + " just now. Reload to try again."
            : "Some case records need repair, so this list may be missing something."}
        </p>
      )}
      {rows.length > 0 ? (
        <>
          <ul className="divide-y">{rows.slice(0, 6)}</ul>
          {more > 0 && (
            <details>
              <summary className={textLink + " cursor-pointer"}>Show {more} more</summary>
              <ul className="divide-y border-t">{rows.slice(6)}</ul>
            </details>
          )}
        </>
      ) : (
        !missing && (
          <div className="flex flex-wrap items-center gap-5 py-6">
            <LiveCrew pose="ivo-cheer" className="h-24 w-24" />
            <div>
              <p className="text-lg font-semibold">That’s everything for today</p>
              <p className="text-muted-foreground">Anything new will show up here.</p>
            </div>
          </div>
        )
      )}
    </section>
  );
}

function StillOwed({ cases, brief }: { cases: HomeCases | null; brief: MoneyBrief | null }) {
  const invoices = brief?.stats.outstanding ?? 0;
  const tracked = !!cases?.tracked;
  const parts = cases && [
    ["Needs a decision", cases.totals.move, "bg-owed-decide"],
    ["Scheduled or on hold", cases.totals.working, "bg-owed-working"],
    ["Waiting on the client", cases.totals.waiting, "bg-owed-promised"],
  ];
  return (
    <section aria-labelledby="home-owed" className={card + " flex flex-col gap-3"}>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 id="home-owed" className={h2}>
          Still owed to you
        </h2>
        <Link href={tracked ? "/dashboard/collectant" : "/dashboard/collectant/invoices"} className={textLink}>
          {tracked ? "Cases" : "Invoices you sent"}
        </Link>
      </div>
      {tracked && cases && parts ? (
        <>
          <p className="figure text-3xl">{money(cases.total)}</p>
          {cases.total > 0 && (
            <div aria-hidden className="flex h-2 gap-1">
              {parts.map(
                ([label, value, tone]) =>
                  Number(value) > 0 && (
                    <span
                      key={label}
                      className={"rounded-full " + tone}
                      style={{ flexGrow: Number(value) }}
                    />
                  ),
              )}
            </div>
          )}
          <dl>
            {parts.map(([label, value, tone]) => (
              <div key={label} className="flex min-h-9 items-center gap-2.5">
                <span className={"size-2 rounded-full " + tone} />
                <dt className="flex-1 text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular-nums">{money(Number(value))}</dd>
              </div>
            ))}
          </dl>
          {invoices > 0 && (
            // Kept apart: a case can describe work that was also invoiced here.
            <p className="flex justify-between gap-3 border-t pt-3">
              <Link href="/dashboard/collectant/invoices" className="text-muted-foreground hover:underline">
                Invoices you sent, counted separately
              </Link>
              <span className="font-semibold tabular-nums">{formatBriefAmount(invoices, "INR")}</span>
            </p>
          )}
          <p className="mt-auto flex justify-between gap-3 border-t pt-3">
            <span className="text-muted-foreground">Case credits this month</span>
            <span className="font-semibold tabular-nums text-success-strong">
              {money(cases.thisMonth)}
            </span>
          </p>
        </>
      ) : brief ? (
        <>
          <p className="figure text-3xl">{formatBriefAmount(invoices, "INR")}</p>
          <dl>
            {(
              [
                ["Overdue", brief.stats.overdue],
                ["Likely this week", brief.stats.likelyThisWeek],
                ["Long overdue", brief.stats.stuck],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex min-h-9 items-center justify-between gap-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular-nums">{formatBriefAmount(value, "INR")}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-auto border-t pt-3 text-sm text-muted-foreground">
            Owed for work you billed somewhere else?{" "}
            <Link
              href="/dashboard/collectant#add"
              className="font-semibold text-info-strong hover:underline"
            >
              Add it to Collectant
            </Link>
          </p>
        </>
      ) : (
        <p className="text-muted-foreground">Your totals couldn’t load. Reload to try again.</p>
      )}
    </section>
  );
}

function CrewAtWork({ cases, persona }: { cases: HomeCases; persona: NavPersona }) {
  const { move, waiting, scheduled, offers, revisions } = cases;
  const crew: {
    slug: Slug;
    busy: boolean;
    pose: CrewPose;
    status: string;
    text: string;
    link: string;
  }[] = [
    {
      slug: "collectant",
      busy: !!cases.tracked,
      ...(move.length
        ? {
            pose: "collectant-ask" as const,
            status: "Needs you",
            text: move[0].payer + ": " + move[0].line,
          }
        : waiting.length
          ? {
              pose: "collectant-wait" as const,
              status: "Waiting",
              text: "Waiting on " + waiting.slice(0, 2).join(" and ") + ".",
            }
          : scheduled
            ? {
                pose: "collectant-wait" as const,
                status: "Scheduled",
                text: count(scheduled, "case is", "cases are") + " scheduled or on hold.",
              }
            : cases.paidCases
              ? {
                  pose: "collectant-paid" as const,
                  status: "All settled",
                  text: "Every balance you added is settled.",
                }
              : {
                  pose: "collectant-work" as const,
                  status: "Ready",
                  text: "Tell me who owes you, and I’ll suggest what to ask.",
                }),
      link: cases.tracked ? "Open cases" : "Add unpaid work",
    },
    {
      slug: "negotiator",
      busy: offers.length > 0,
      pose: offers.length ? "negotiator-work" : "negotiator-done",
      status: offers.length ? count(offers.length, "offer", "offers") : "Ready",
      text: offers.length
        ? offers[0].payer + "’s offer is waiting to be checked against your hours and costs."
        : "Got a new offer? I’ll check it against your hours, costs and usage.",
      link: offers.length ? "See the numbers" : "Check an offer",
    },
    {
      slug: "reviewer",
      busy: revisions.length > 0,
      pose: revisions.length ? "reviewer-work" : "reviewer-done",
      status: revisions.length ? count(revisions.length, "change to read", "changes to read") : "Ready",
      text: revisions.length
        ? revisions[0].payer + " sent revised terms. Compare them before you agree."
        : "When a client changes the terms, I’ll show you what moved.",
      link: revisions.length ? "See what changed" : "Compare terms",
    },
  ];
  const busy = crew.some((c) => c.busy);
  const section = (
    <section aria-labelledby="home-crew" className="space-y-3">
      <h2 id="home-crew" className={h2}>
        Your crew
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {crew.map(({ slug, busy, pose, status, text, link }) => {
          const product = lookup(slug)!;
          const card = (
            <Tilt key={slug}>
              <article className="flex h-full gap-4 rounded-2xl border bg-card p-5">
                <LiveCrew pose={pose} className="tilt-front h-20 w-[4.5rem]" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="font-semibold">{product.name}</span>
                    <span className="text-xs text-muted-foreground">{status}</span>
                  </p>
                  <p className="mt-1 flex-1 text-sm text-muted-foreground">{text}</p>
                  <Link href={product.href} className={textLink}>
                    {link} <ChevronRight className="size-4" />
                  </Link>
                </div>
              </article>
            </Tilt>
          );
          // Open work always shows, even for a product taken out of the menu.
          return busy ? (
            card
          ) : (
            <IfChosen key={slug} slugs={[slug]} persona={persona}>
              {card}
            </IfChosen>
          );
        })}
      </div>
    </section>
  );
  return busy ? (
    section
  ) : (
    <IfChosen slugs={crew.map((c) => c.slug)} persona={persona}>
      {section}
    </IfChosen>
  );
}

export function DailyHome({
  cases,
  brief,
  readOnly,
  persona,
}: {
  cases: HomeCases | null;
  brief: MoneyBrief | null;
  readOnly: boolean;
  persona: NavPersona;
}) {
  const notes: Record<string, string> = {};
  if (cases?.open) notes.collectant = count(cases.open, "open case", "open cases");
  if (cases?.offers.length)
    notes.negotiator = count(cases.offers.length, "offer to check", "offers to check");
  if (cases?.revisions.length)
    notes.reviewer = count(cases.revisions.length, "revision to read", "revisions to read");
  return (
    <>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <NeedsYou cases={cases} brief={brief} readOnly={readOnly} />
        <div className="grid min-w-0 content-start gap-5">
          <StillOwed cases={cases} brief={brief} />
          <section aria-labelledby="home-week" className={card}>
            <h2 id="home-week" className={h2 + " flex min-h-9 items-center"}>
              This week in Collectant
            </h2>
            {cases?.week.length ? (
              <ul className="divide-y">
                {cases.week.map((item) => (
                  <li key={item.id}>
                    <Link href={caseHref(item.id)} className="block min-h-11 py-3 hover:underline">
                      <span className="block text-sm text-muted-foreground">{shortDate(item.on)}</span>
                      <span className="font-semibold">{item.payer}</span>
                      <span className="block text-sm text-muted-foreground">Check this case again</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-2 text-sm text-muted-foreground">
                {cases
                  ? "No case checks are scheduled in the next 7 days."
                  : "Your case checks couldn’t load."}
              </p>
            )}
          </section>
        </div>
      </div>
      {cases && <CrewAtWork cases={cases} persona={persona} />}
      <YourProducts persona={persona} notes={notes} />
    </>
  );
}

type Start = { hello: string; title: string; body: string; path: string; cta: string; pose: CrewPose };
const starts: Partial<Record<Slug, Start>> = {
  collectant: {
    hello: "Let’s get your first payment moving",
    title: "Tell Collectant who owes you",
    body: "A chat, an email or an invoice is enough to start",
    path: "#add",
    cta: "Add unpaid work",
    pose: "collectant-ask",
  },
  negotiator: {
    hello: "Let’s see what your next job is worth",
    title: "Show Negotiator an offer",
    body: "Paste their message, then add your hours and costs",
    path: "#add",
    cta: "Check an offer",
    pose: "negotiator-work",
  },
  reviewer: {
    hello: "Let’s read those terms before you agree",
    title: "Give Reviewer the first version",
    body: "Paste the terms, then the new ones when they change",
    path: "#add",
    cta: "Check terms",
    pose: "reviewer-work",
  },
  invoices: {
    hello: "Let’s get your first invoice out",
    title: "Create an invoice",
    body: "I’ll ask for your business details once, then remember them",
    path: "/new",
    cta: "Create invoice",
    pose: "ivo-paper",
  },
};
const order: Slug[] = ["collectant", "negotiator", "reviewer", "invoices"];

export function FirstDayHome({
  name,
  paymentReady,
  chosen,
}: {
  name: string;
  paymentReady: boolean;
  chosen: readonly Slug[];
}) {
  const first = order.find((slug) => chosen.includes(slug)) ?? chosen[0] ?? "collectant";
  const product = lookup(first)!;
  const start = starts[first] ?? {
    hello: "Let’s set up " + product.name,
    title: "Open " + product.name,
    body: product.steps[0].replace(/\.$/, ""),
    path: "",
    cta: "Open",
    pose: "ivo-point" as const,
  };
  // Payment details only matter to someone who is collecting money here.
  const paid = chosen.some((slug) => lookup(slug)!.category === "Money") || !chosen.length;
  const steps: { title: string; body: string; done: boolean; href?: string; cta?: string }[] = [
    { title: "Create your account", body: name, done: true },
    { ...start, href: product.href + start.path, done: false },
    ...(paid
      ? [
          {
            title: "Add your UPI or bank details",
            body: "So your clients can pay you directly",
            done: paymentReady,
            href: "/dashboard/settings/payments",
            cta: "Add",
          },
        ]
      : []),
  ];
  const next = steps.findIndex((s) => !s.done);
  const also = chosen
    .filter((slug) => slug !== first)
    .map((slug) => ({ slug, why: lookup(slug)!.description }));
  const ideas = suggestionsFor(chosen.length ? chosen : [first]);
  return (
    <>
      <section
        aria-labelledby="home-start"
        className={cn(
          "grid items-center gap-6 rounded-2xl border p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]",
          first === "collectant"
            ? "bg-crew-collectant-panel"
            : first === "negotiator"
              ? "bg-crew-negotiator-panel"
              : first === "reviewer"
                ? "bg-crew-reviewer-panel"
                : "bg-info-subtle",
        )}
      >
        <div className="flex items-center gap-5 lg:flex-col lg:text-center">
          <LiveCrew pose={start.pose} className="h-28 w-28 shrink-0 lg:h-44 lg:w-52" />
          <div>
            <h2 id="home-start" className="font-display text-xl font-bold tracking-tight sm:text-2xl">
              {start.hello}
            </h2>
            <p className="mt-1.5 text-muted-foreground">Start here. Everything else can wait.</p>
          </div>
        </div>
        <ol className="divide-y rounded-2xl bg-card px-5">
          {steps.map((step, i) => (
            <li key={step.title} className="flex flex-wrap items-center gap-x-3.5 gap-y-3 py-4">
              <span
                aria-hidden
                className={
                  "grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold " +
                  (step.done ? "bg-success-subtle text-success-strong" : "bg-muted")
                }
              >
                {step.done ? <Check className="size-4" /> : i}
              </span>
              <div className="min-w-0 flex-[1_1_12rem]">
                <p className="font-semibold">{step.title}</p>
                <p className="text-sm text-muted-foreground">{step.body}</p>
              </div>
              {step.done || !step.href ? (
                <span className="text-sm text-success-strong max-sm:sr-only">Done</span>
              ) : (
                <Button
                  asChild
                  variant={i === next ? "default" : "outline"}
                  className="max-sm:ml-[2.875rem]"
                >
                  <Link href={step.href}>{step.cta}</Link>
                </Button>
              )}
            </li>
          ))}
        </ol>
      </section>
      {also.length > 0 && (
        <section aria-labelledby="home-also" className="space-y-3">
          <h2 id="home-also" className={h2}>
            Also in your menu
          </h2>
          <ProductCards items={also} />
        </section>
      )}
      {ideas.length > 0 && (
        <section aria-labelledby="home-other" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="home-other" className={h2}>
              When you need more
            </h2>
            <Link href="/dashboard/products" className={textLink}>
              Add products
            </Link>
          </div>
          <ProductCards items={ideas} />
        </section>
      )}
    </>
  );
}

function ProductCards({ items }: { items: { slug: Slug; why: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map(({ slug, why }) => {
        const product = lookup(slug)!;
        return (
          <Link
            key={slug}
            href={product.href}
            className="flex items-center gap-3 rounded-2xl border bg-card p-4 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ProductMark product={product} small />
            <span>
              <span className="block font-semibold">{product.name}</span>
              <span className="text-sm text-muted-foreground">{why}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
