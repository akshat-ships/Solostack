"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LiveCrew } from "@/features/crew/live-crew";
import { cn } from "@/lib/utils";
import {
  bundles,
  categories,
  products,
  lookup,
  suggestionsFor,
  type Product,
  type Slug,
} from "./catalog";
import { ProductMark } from "./mark";
import { useBundle } from "./preferences";
import { WorksTogether } from "./together";

const lines: Record<(typeof categories)[number], string> = {
  Money: "Bill it, chase it, know it arrived",
  Agreements: "Agree it properly before you start",
  "Client work": "Look organised to every client",
  Operations: "Know where work and time stand",
};

export function ProductExplorer({
  scope,
  preview,
  openSample,
  initialDetail,
  preset,
  suggestion,
  usual = preview ? ["collectant"] : [],
}: {
  scope: string;
  /** The menu someone already has before choosing anything. */
  usual?: Slug[];
  initialDetail?: Slug;
  preset?: string;
  suggestion?: Slug;
  preview?: boolean;
  openSample?: (slug: Slug) => void;
}) {
  const [detail, setDetail] = useState<Product | undefined>(() =>
    initialDetail ? lookup(initialDetail) : undefined,
  );
  const bundle = useBundle(scope);
  const selected = bundle.ids ?? usual;
  const suggested = suggestion && lookup(suggestion);
  function toggle(slug: Slug) {
    bundle.save(selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug]);
  }
  function choice(p: Product) {
    const added = selected.includes(p.slug);
    return (
      <Button
        variant="outline"
        className={cn("w-24 shrink-0", added && "text-muted-foreground")}
        disabled={bundle.pending}
        aria-pressed={added}
        aria-label={(added ? "Remove " : "Add ") + p.name}
        onClick={() => toggle(p.slug)}
      >
        {added ? "Remove" : "Add"}
      </Button>
    );
  }
  const have = products.filter((p) => selected.includes(p.slug));
  const ideas: { slug: Slug; why: string }[] = have.length
    ? suggestionsFor(selected)
    : (["collectant", "negotiator", "reviewer", "invoices"] as const).map((slug) => ({
        slug,
        why: lookup(slug)!.description,
      }));
  const say = !have.length
    ? "Pick the one thing you need today. You can add more when you need them."
    : have.length === 1
      ? "One is enough to begin. Add the next when a job calls for it."
      : have.length > 6
        ? "That’s plenty to start with. You can trim it any time."
        : "Nice. These work well side by side.";
  function name(p: Product) {
    const style = "font-semibold hover:text-primary hover:underline";
    return preview ? (
      <button type="button" className={style} onClick={() => setDetail(p)}>
        {p.name}
      </button>
    ) : (
      <Link href={p.href} className={style}>
        {p.name}
      </Link>
    );
  }
  function row(p: Product, line = p.description) {
    return (
      <li key={p.slug} className="flex items-center gap-4 py-3.5">
        <ProductMark product={p} small />
        <div className="min-w-0 flex-1">
          {name(p)}
          <p className="text-sm text-muted-foreground">{line}</p>
        </div>
        {choice(p)}
      </li>
    );
  }
  const sets = (
    <div className="grid gap-4 sm:grid-cols-3">
      {bundles.map((b) => {
        const all = b.ids.every((id) => selected.includes(id));
        return (
          <button
            key={b.name}
            type="button"
            disabled={bundle.pending || all}
            aria-pressed={all}
            onClick={() => bundle.save([...new Set([...selected, ...b.ids])])}
            className={cn(
              "rounded-2xl border bg-card p-4 text-left transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              b.name === preset && "border-primary",
              all && "bg-info-subtle hover:border-border",
            )}
          >
            <span className="flex items-center justify-between gap-2 font-semibold">
              {b.name}
              {all && <Check aria-hidden className="size-4 text-info-strong" />}
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">
              {b.ids.map((id) => lookup(id)!.name).join(", ")}
            </span>
          </button>
        );
      })}
    </div>
  );
  const box = "rounded-2xl border bg-card px-5 pb-2 pt-5";
  const h2 = "font-display text-lg font-bold";

  return (
    <section className="space-y-5">
      <header className="space-y-1.5">
        <h1 className="page-title">{have.length ? "Your products" : "What do you need first?"}</h1>
        <p className="text-muted-foreground">
          Each one works alone, and passes work to the others when you add them.
        </p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="space-y-4 rounded-2xl border bg-card p-5 lg:sticky lg:top-20 lg:order-2">
          <div className="flex items-center gap-3">
            <LiveCrew pose="ivo-point" className="h-16 w-20" />
            <p className="text-sm font-medium text-pretty">{say}</p>
          </div>
          <WorksTogether chosen={selected} title="How they work together" className="border-t pt-4" />
          {bundle.warning && (
            <div
              role="alert"
              className="space-y-2 rounded-lg bg-warning-subtle p-3 text-sm text-warning-strong"
            >
              <p>{bundle.warning}</p>
              <Button variant="outline" onClick={() => window.location.reload()}>
                Reload
              </Button>
            </div>
          )}
          {!preview && have.length > 0 && (
            <Button asChild className="w-full">
              <Link href="/dashboard">Open my workspace</Link>
            </Button>
          )}
          {bundle.canSync && (
            <Button
              variant="outline"
              className="w-full"
              disabled={bundle.pending}
              onClick={() => bundle.save(selected)}
            >
              Save to my account
            </Button>
          )}
          {bundle.guest && bundle.ids && (
            <Button
              variant="ghost"
              className="w-full"
              disabled={bundle.pending}
              onClick={() => bundle.save(null)}
            >
              Go back to the usual menu
            </Button>
          )}
          <p className="text-sm text-muted-foreground">
            This changes your menu only. Your plan, permissions and data stay the same.
          </p>
          <p role="status" className="text-sm text-muted-foreground">
            {bundle.status}
          </p>
        </aside>

        <div className="space-y-5 lg:order-1">
          {suggested && !selected.includes(suggested.slug) && (
            <div className="flex items-center gap-4 rounded-2xl border bg-info-subtle p-4">
              <ProductMark product={suggested} small />
              <p className="min-w-0 flex-1 font-medium">You were looking at {suggested.name}. Add it?</p>
              {choice(suggested)}
            </div>
          )}
          {have.length > 0 && (
            <section aria-label="In your menu" className="rounded-2xl border bg-card px-5 py-2">
              <ul className="divide-y">{have.map((p) => row(p))}</ul>
            </section>
          )}
          {ideas.length > 0 && (
            <section aria-labelledby="product-ideas" className={box}>
              <h2 id="product-ideas" className={h2}>
                {have.length ? "Goes well with what you have" : "Most people start with one of these"}
              </h2>
              <ul className="mt-2 divide-y">{ideas.map(({ slug, why }) => row(lookup(slug)!, why))}</ul>
            </section>
          )}
          {!have.length && (
            <section aria-labelledby="product-sets" className="space-y-3">
              <h2 id="product-sets" className={h2}>
                Or start with a small set
              </h2>
              {sets}
            </section>
          )}
          <details className="group rounded-2xl border bg-card" open={!!initialDetail || undefined}>
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              Looking for something else? See all {products.length}
              <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-6 border-t p-5">
              {have.length > 0 && sets}
              {categories.map((category) => (
                <section key={category}>
                  <div className="flex flex-wrap items-baseline gap-x-3 border-b pb-3">
                    <h2 className={h2}>{category}</h2>
                    <p className="text-sm text-muted-foreground">{lines[category]}</p>
                  </div>
                  <ul className="divide-y">
                    {products.filter((p) => p.category === category).map((p) => row(p))}
                  </ul>
                </section>
              ))}
            </div>
          </details>
        </div>
      </div>
      {detail && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={() => setDetail(undefined)}
          aria-labelledby="product-name"
          className="m-auto w-[92%] max-w-md space-y-5 rounded-lg border bg-card p-6 text-foreground backdrop:bg-foreground/40"
        >
          <div className="flex items-center gap-3">
            <ProductMark product={detail} />
            <h2
              id="product-name"
              className="min-w-0 flex-1 text-lg font-semibold [overflow-wrap:anywhere]"
            >
              {detail.name}
            </h2>
            <Button
              size="lg"
              variant="ghost"
              className="w-11 p-0"
              aria-label="Close details"
              onClick={() => setDetail(undefined)}
            >
              <X />
            </Button>
          </div>
          <p>{detail.description}</p>
          <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
            {detail.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            {choice(detail)}
            {["collectant", "reviewer", "negotiator"].includes(detail.slug) ? (
              <Button size="lg" onClick={() => openSample?.(detail.slug)}>
                Open sample <ArrowRight />
              </Button>
            ) : (
              <span className="text-sm text-muted-foreground">Available in the signed-in workspace</span>
            )}
          </div>
        </dialog>
      )}
    </section>
  );
}
