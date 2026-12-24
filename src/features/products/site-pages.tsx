import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  pill,
  RuledSection,
  SitePage,
  siteHeading,
  siteTitle,
} from "@/components/marketing/site";
import { CrewFace } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";
import { cn } from "@/lib/utils";
import { lookup, type Product } from "./catalog";
import { productEntry } from "./destination";
import { categoryInk, ProductGlyph } from "./mark";
import { agents, inPart, isAgent, items, parts, type Agent } from "./site-copy";

const agentLook: Record<Agent, { panel: string; rule: string; ink: string }> = {
  collectant: {
    panel: "bg-crew-collectant-tint/40",
    rule: "border-crew-collectant-solid",
    ink: "text-crew-collectant-ink",
  },
  negotiator: {
    panel: "bg-crew-negotiator-tint/40",
    rule: "border-crew-negotiator-solid",
    ink: "text-crew-negotiator-ink",
  },
  reviewer: {
    panel: "bg-crew-reviewer-tint/40",
    rule: "border-crew-reviewer-solid",
    ink: "text-crew-reviewer-ink",
  },
};

export function AgentPage({ slug, signedIn }: { slug: Agent; signedIn: boolean }) {
  const agent = agents[slug];
  const look = agentLook[slug];
  const product = lookup(slug)!;
  return (
    <SitePage>
      <div className="space-y-5">
        <nav aria-label="Agents" className="flex flex-wrap gap-2.5">
          {(Object.keys(agents) as Agent[]).map((key) => (
            <Link
              key={key}
              href={"/products/" + key}
              aria-current={key === slug ? "page" : undefined}
              className={cn(pill, "min-h-14 gap-3 py-1.5 pl-2 pr-5 text-base")}
            >
              <CrewFace who={key} className="rounded-full" />
              {lookup(key)!.name}
            </Link>
          ))}
        </nav>
        <section
          className={cn(
            "grid items-center gap-8 rounded-band p-7 sm:p-12 lg:grid-cols-[1.3fr_1fr] lg:p-16",
            look.panel,
          )}
        >
          <div>
            <h1 className={siteTitle}>{agent.title}</h1>
            <p className="mb-7 mt-5 max-w-[520px] text-xl">{agent.lead}</p>
            <Button asChild size="lg">
              <Link href={productEntry(product.href, signedIn)} data-cta={"product_" + slug}>
                {signedIn ? "Open " + product.name : "Try it on one job"}
              </Link>
            </Button>
          </div>
          <div className="flex flex-col items-center">
            <LiveCrew pose={`${slug}-work`} alt={product.name} className="h-[250px] w-full max-w-[260px]" />
            <p className="relative -mt-4 min-w-60 rounded-band bg-card px-6 py-4">
              <span className="text-muted-foreground">{agent.sample[0]}</span>
              <span className="block font-display text-3xl font-extrabold tabular-nums tracking-tight">
                {agent.sample[1]}
              </span>
              <span className={cn("font-semibold", look.ink)}>{agent.sample[2]}</span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">A made-up example</p>
          </div>
        </section>
      </div>
      <section className="space-y-7">
        <h2 className={siteHeading}>How a job goes</h2>
        <ol className="scroll-tip grid gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
          {agent.steps.map(([title, text]) => (
            <li key={title} className={cn("border-t-[3px] pt-4", look.rule)}>
              <h3 className="font-display text-xl font-extrabold tracking-tight">{title}</h3>
              <p className="mt-1.5 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <RuledSection
        title="Fair questions"
        items={agent.questions.map(([title, text]) => ({ title, text }))}
      />
    </SitePage>
  );
}

export function ItemPage({ product, signedIn }: { product: Product; signedIn: boolean }) {
  if (isAgent(product.slug)) return null;
  const copy = items[product.slug];
  const next = lookup(product.next)!;
  return (
    <SitePage>
      <div className="space-y-7">
        <nav aria-label={product.category + " products"} className="flex flex-wrap gap-2">
          {inPart(product.category).map((p) => (
            <Link
              key={p.slug}
              href={"/products/" + p.slug}
              aria-current={p === product ? "page" : undefined}
              className={pill}
            >
              {p.name}
            </Link>
          ))}
        </nav>
        <section className="grid items-center gap-x-14 gap-y-9 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col items-start gap-4">
            <p className="flex items-center gap-2.5 font-semibold">
              <ProductGlyph product={product} />
              {product.name}
            </p>
            <h1 className={siteTitle}>{copy.title}</h1>
            <p className="text-lg text-muted-foreground">
              {product.description} {copy.who}
            </p>
            <Button asChild size="lg">
              <Link href={productEntry(product.href, signedIn)} data-cta={"product_" + product.slug}>
                {signedIn ? "Open " + product.name : "Start with this one"}
              </Link>
            </Button>
          </div>
          <figure className="rounded-band bg-muted p-5 sm:p-9">
            <div className="rounded-2xl border bg-card px-5 pb-2 pt-4">
              <p className="flex items-center gap-2.5 pb-3 font-semibold">
                <ProductGlyph product={product} />
                {product.name}
              </p>
              <ul>
                {copy.rows.map(([name, detail, status]) => (
                  <li
                    key={name}
                    className="flex items-center justify-between gap-3.5 border-t py-3 text-sm"
                  >
                    <span>
                      <strong className="text-base font-semibold">{name}</strong>
                      <span className="block text-muted-foreground">{detail}</span>
                    </span>
                    <span className="text-right font-semibold">{status}</span>
                  </li>
                ))}
              </ul>
            </div>
            <figcaption className="mt-3 text-sm text-muted-foreground">A made-up example</figcaption>
          </figure>
        </section>
      </div>
      <section className="space-y-5">
        <h2 className={siteHeading}>How it works</h2>
        <ol className="scroll-tip grid gap-x-8 lg:grid-cols-3">
          {product.steps.map((step, i) => (
            <li key={step} className="flex gap-3.5 border-t py-4">
              <span className={cn("font-semibold", categoryInk[product.category])}>{i + 1}</span>
              {step.replace(/\.$/, "")}
            </li>
          ))}
        </ol>
      </section>
      <section className="grid items-center gap-x-12 gap-y-5 lg:grid-cols-[1fr_1.6fr]">
        <h2 className={siteHeading}>Works alone. Better with</h2>
        <Link
          href={"/products/" + next.slug}
          className="flex items-center gap-4 rounded-tile border px-6 py-5 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ProductGlyph product={next} className="size-7" />
          <span className="min-w-0 flex-1">
            <strong className="font-semibold">{next.name}</strong>
            <span className="block text-muted-foreground">{product.why}</span>
          </span>
          <ArrowRight className="size-5 shrink-0" aria-hidden />
        </Link>
      </section>
    </SitePage>
  );
}

export function PartPage({ part, signedIn }: { part: (typeof parts)[number]; signedIn: boolean }) {
  const start = lookup(part.start)!;
  return (
    <SitePage>
      <div className="space-y-7">
        <nav aria-label="Categories" className="flex flex-wrap gap-2">
          {parts.map((p) => (
            <Link
              key={p.slug}
              href={"/products/" + p.slug}
              aria-current={p === part ? "page" : undefined}
              className={pill}
            >
              {p.name}
            </Link>
          ))}
        </nav>
        <section className="flex flex-wrap items-center gap-x-12 gap-y-6">
          <div className="flex flex-[1.5_1_340px] flex-col items-start gap-3.5">
            <p className={cn("font-semibold", categoryInk[part.name])}>{part.name}</p>
            <h1 className={siteTitle}>{part.title}</h1>
            <p className="max-w-[520px] text-lg text-muted-foreground">{part.lead}</p>
            <Button asChild size="lg">
              <Link href={productEntry(start.href, signedIn)} data-cta={"part_" + part.slug}>
                {part.cta}
              </Link>
            </Button>
          </div>
          <LiveCrew pose={part.pose} className="size-[230px]" />
        </section>
      </div>
      <section className="space-y-5">
        <h2 className={siteHeading}>How they work together</h2>
        <ol className="scroll-tip grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {part.flow.map(([title, slug], i) => {
            const p = lookup(slug)!;
            return (
              <li key={slug} className="flex flex-col gap-2 rounded-tile border px-5 py-5">
                <span className="text-sm text-muted-foreground">Step {i + 1}</span>
                <h3 className="font-sans text-lg font-semibold tracking-normal">{title}</h3>
                <span className="flex items-center gap-2.5 text-muted-foreground">
                  <ProductGlyph product={p} />
                  {p.name}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="text-muted-foreground">{part.tip}</p>
      </section>
      <section className="space-y-3">
        <h2 className={siteHeading}>Everything in this part</h2>
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {inPart(part.name).map((p) => (
            <li key={p.slug} className="border-t">
              <Link
                href={"/products/" + p.slug}
                className="group flex gap-3.5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ProductGlyph product={p} className="mt-0.5" />
                <span>
                  <strong className="font-semibold group-hover:text-primary">{p.name}</strong>
                  <span className="block text-muted-foreground">{p.description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </SitePage>
  );
}
