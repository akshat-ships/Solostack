"use client";
import { useState } from "react";
import { Search } from "lucide-react";
import { CrewBand } from "@/components/marketing/site";

export type GuideGroup = { title: string; links: [string, string][] };

export function GuideFinder({ groups }: { groups: GuideGroup[] }) {
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const found = groups
    .map((g) => ({
      ...g,
      links: g.links.filter(([label]) => (g.title + " " + label).toLowerCase().includes(wanted)),
    }))
    .filter((g) => g.links.length);
  return (
    <div className="space-y-10">
      <label className="flex max-w-xl items-center gap-2.5 rounded-full border border-input px-4 py-1 focus-within:ring-2 focus-within:ring-ring">
        <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="sr-only">Search the guides</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search, like “signature”"
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
        />
      </label>
      <div className="grid gap-x-12 gap-y-9 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
        {found.map((g) => (
          <section key={g.title}>
            <h2 className="mb-2 font-sans text-xl font-semibold tracking-normal">{g.title}</h2>
            <ul>
              {g.links.map(([label, id]) => (
                <li key={label} className="border-t">
                  <a href={"#" + id} className="flex min-h-12 items-center py-2 hover:text-primary">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!found.length && (
          <p className="text-muted-foreground">Nothing matches yet. Try a shorter word, or ask us.</p>
        )}
      </div>
      <CrewBand
        pose="ivo-think"
        title="Rather ask someone?"
        text="Ivo answers inside the app, and people answer by email."
        href="/contact"
        cta="Contact us"
        track="docs_contact"
      />
    </div>
  );
}
