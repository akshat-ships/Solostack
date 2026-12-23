"use client";
import { useState } from "react";
import { ArrowRight, Check, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bundles, categories, products, lookup, type Product, type Slug } from "./catalog";
import { ProductMark } from "./mark";
import { useBundle } from "./preferences";

export function ProductExplorer({
  scope,
  preview,
  openSample,
  initialDetail,
  preset,
  suggestion,
}: {
  scope?: string;
  initialDetail?: Slug;
  preset?: string;
  suggestion?: Slug;
  preview?: boolean;
  openSample?: (slug: Slug) => void;
}) {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<Product | undefined>(() =>
    initialDetail ? lookup(initialDetail) : undefined,
  );
  const bundle = useBundle(scope ?? "public");
  const selected = bundle.ids ?? (preview ? ["collectant" as const] : []);
  const chosen = bundles.find((b) => b.name === preset);
  const suggested = suggestion && lookup(suggestion);
  const visible = products.filter(
    (p) =>
      (category === "All" || p.category === category) &&
      (p.name + " " + p.description).toLowerCase().includes(query.trim().toLowerCase()),
  );
  function toggle(slug: Slug) {
    bundle.save(selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug]);
  }
  function choice(p: Product) {
    const added = selected.includes(p.slug);
    return (
      <Button
        variant={added ? "secondary" : "outline"}
        size="lg"
        disabled={bundle.pending}
        aria-pressed={added}
        aria-label={(added ? "Remove " : "Add ") + p.name}
        onClick={() => toggle(p.slug)}
      >
        {added ? <Check /> : <Plus />}
        {added ? "Added" : "Add"}
      </Button>
    );
  }
  function launch(p: Product) {
    if (!preview)
      return (
        <Button asChild size="lg" variant="ghost">
          <a href={scope ? p.href : "/products/" + p.slug}>
            {scope ? "Open" : "Explore"}
            <ArrowRight />
          </a>
        </Button>
      );
    return (
      <Button variant="ghost" size="lg" onClick={() => setDetail(p)}>
        Explore <ArrowRight />
      </Button>
    );
  }
  return (
    <section className="space-y-7">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {scope ? "Your Stackivo products" : "Choose your Stackivo products"}
        </h1>
        <p className="text-muted-foreground">
          {scope
            ? "Add the tools you use to your sidebar. Remove a shortcut anytime without losing work."
            : "Start with one workspace. Bring in another when the work calls for it."}
        </p>
      </header>
      {scope && (
        <section className="space-y-4 rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold" aria-live="polite">
              My bundle · {selected.length}
            </h2>
            {bundle.ids && (
              <Button
                variant="ghost"
                size="lg"
                disabled={bundle.pending}
                onClick={() => bundle.save(null)}
              >
                Restore default menu
              </Button>
            )}
            <span role="status" className="text-sm text-muted-foreground">
              {bundle.status}
            </span>
            {bundle.canSync && (
              <Button
                size="lg"
                variant="outline"
                disabled={bundle.pending}
                onClick={() => bundle.save(selected)}
              >
                Save to account
              </Button>
            )}
          </div>
          {bundle.warning && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warning-subtle px-4 py-2 text-sm text-warning-strong"
            >
              {bundle.warning}
              <Button size="lg" variant="outline" onClick={() => window.location.reload()}>
                Reload
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {selected.map((slug) => (
              <button
                key={slug}
                disabled={bundle.pending}
                aria-label={"Unpin " + lookup(slug)!.name}
                className="flex min-h-11 items-center gap-3 rounded-lg bg-info-subtle px-3 text-sm font-medium text-info-strong hover:bg-accent"
                onClick={() => toggle(slug)}
              >
                {lookup(slug)!.name}
                <X className="size-4" />
              </button>
            ))}
            {!selected.length && (
              <p className="text-sm text-muted-foreground">
                Choose individual tools below or add a set.
              </p>
            )}
          </div>
          {suggested && !selected.includes(suggested.slug) && (
            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              <ProductMark product={suggested} small />
              <p className="min-w-0 flex-1 font-medium">{suggested.name}</p>
              {choice(suggested)}
            </div>
          )}
          <div className="grid gap-3 border-t pt-4 lg:grid-cols-3">
            <h3 className="text-sm font-medium lg:col-span-3">
              {chosen ? "Your selection · " + chosen.name : "Suggested sets"}
            </h3>
            {chosen && (
              <p className="text-sm text-muted-foreground lg:col-span-3">
                {chosen.ids.every((id) => selected.includes(id))
                  ? "All selected tools are in your bundle. Open one below."
                  : "Select the highlighted set to add its shortcuts, or choose individual tools below."}
              </p>
            )}
            {bundles.map((b) => (
              <Button
                key={b.name}
                className="h-auto justify-start whitespace-normal px-3 py-3 text-left disabled:opacity-100"
                variant={b === chosen ? "default" : "outline"}
                size="lg"
                disabled={bundle.pending || b.ids.every((id) => selected.includes(id))}
                aria-pressed={b.ids.every((id) => selected.includes(id))}
                title={b.ids.map((id) => lookup(id)!.name).join(", ")}
                onClick={() => bundle.save([...new Set([...selected, ...b.ids])])}
              >
                {b.ids.every((id) => selected.includes(id)) ? <Check /> : <Plus />}
                <span>
                  {b.name}
                  <span
                    className={
                      "block text-xs font-normal " +
                      (b === chosen ? "text-primary-foreground" : "text-muted-foreground")
                    }
                  >
                    {b.ids.map((id) => lookup(id)!.name).join(" · ")}
                  </span>
                </span>
              </Button>
            ))}
          </div>
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {["All", ...categories].map((c) => (
            <Button
              key={c}
              size="lg"
              className="px-3"
              variant={category === c ? "secondary" : "ghost"}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </Button>
          ))}
        </div>
        <label className="flex min-h-11 w-full items-center gap-2 rounded-lg border bg-card px-3 focus-within:ring-2 focus-within:ring-ring sm:w-auto">
          <Search className="size-4 text-muted-foreground" />
          <input
            type="search"
            placeholder="Find a product"
            aria-label="Find a product"
            value={query}
            className="w-full min-w-0 bg-transparent text-sm outline-none"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((p) => (
          <article
            key={p.slug}
            className="flex flex-col gap-4 rounded-lg border bg-card p-5 transition-colors hover:border-primary/50"
          >
            <div className="flex items-center gap-3">
              <ProductMark product={p} />
              <div>
                <h2 className="font-display text-lg font-semibold">{p.name}</h2>
                <p className="text-xs font-medium text-muted-foreground">{p.category}</p>
              </div>
            </div>
            <p className="mb-2 flex-1 leading-relaxed text-muted-foreground">{p.description}</p>
            <div className="flex flex-wrap items-center justify-between border-t pt-3">
              {launch(p)}
              {scope && choice(p)}
            </div>
          </article>
        ))}
      </div>
      {!visible.length && (
        <Button
          size="lg"
          variant="outline"
          onClick={() => {
            setQuery("");
            setCategory("All");
          }}
        >
          No matches · Clear filters
        </Button>
      )}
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
              <span className="text-sm text-muted-foreground">
                Available in the signed-in workspace
              </span>
            )}
          </div>
        </dialog>
      )}
    </section>
  );
}
