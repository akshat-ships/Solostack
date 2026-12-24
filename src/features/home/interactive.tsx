"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { NavPersona } from "@/constants/navigation";
import { CrewFace } from "../crew/crew";
import { ProductMark } from "../products/mark";
import type { Slug } from "../products/catalog";
import { WorksTogether } from "../products/together";
import { useChosen, useProductMenu } from "../products/workspace-menu";
import { openIvo, openIvoMoneyAction } from "../ai-workflows/components/ivo-entry-point";
import type { BriefAction } from "../ai-workflows/money-brief";

export function AskIvo({
  placeholder = "Ask Ivo or hand something over",
  className,
}: {
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className={cn(
        "flex w-full items-center gap-3 rounded-full border bg-card p-1.5 focus-within:ring-2 focus-within:ring-ring sm:max-w-sm",
        className,
      )}
      onSubmit={(event) => {
        event.preventDefault();
        openIvo(text.trim() || undefined);
        setText("");
      }}
    >
      <CrewFace who="ivo" className="rounded-full" />
      <label htmlFor="home-ivo" className="sr-only">
        Ask Ivo
      </label>
      <input
        id="home-ivo"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
      />
      <Button size="icon" type="submit" aria-label="Ask Ivo">
        <ArrowUp />
      </Button>
    </form>
  );
}

/** Ready-made questions. Pressing one opens Ivo with the words filled in. */
export function IvoPrompts({ prompts }: { prompts: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {prompts.map((p) => (
        <Button
          key={p}
          variant="outline"
          className="h-auto min-h-10 whitespace-normal py-2 text-left"
          onClick={() => openIvo(p)}
        >
          {p}
        </Button>
      ))}
    </div>
  );
}

/** Money actions open Ivo's approval card. Nothing runs from this button. */
export function BriefButton({
  action,
  readOnly,
  quiet = false,
}: {
  action: BriefAction;
  readOnly: boolean;
  quiet?: boolean;
}) {
  const variant = quiet ? "ghost" : "outline";
  if (action.type === "open")
    return (
      <Button asChild variant={variant} className="px-4">
        <Link href={action.href}>{action.label}</Link>
      </Button>
    );
  if (readOnly) return null;
  return (
    <Button
      type="button"
      variant={variant}
      className="px-4"
      onClick={() =>
        action.type === "money" ? openIvoMoneyAction(action.request) : openIvo(action.prompt)
      }
    >
      {action.label}
    </Button>
  );
}

/** Hides an agent's card when the agent isn't in the menu and has nothing open. */
export function IfChosen({
  slugs,
  persona,
  children,
}: {
  slugs: Slug[];
  persona: NavPersona;
  children: React.ReactNode;
}) {
  const chosen = useChosen(persona);
  return slugs.some((slug) => chosen.includes(slug)) ? children : null;
}

export function YourProducts({
  persona,
  notes,
}: {
  persona: NavPersona;
  notes: Record<string, string>;
}) {
  const { groups } = useProductMenu(persona);
  const chosen = useChosen(persona);
  return (
    <section aria-labelledby="home-products" className="rounded-2xl border bg-card p-5 sm:px-6">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 id="home-products" className="font-semibold">
          Your products
        </h2>
        <Link
          href="/dashboard/products"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-info-strong hover:underline"
        >
          Add or remove
        </Link>
      </div>
      {!groups.length && (
        <p className="mt-1 text-muted-foreground">
          Nothing in your menu yet. Add the first product you need.
        </p>
      )}
      <div className="mt-2 grid gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
        {groups.map((group) => (
          <div key={group.label}>
            <h3 className="text-sm text-muted-foreground">{group.label}</h3>
            <ul className="mt-1">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="-mx-2 flex min-h-14 items-center gap-3 rounded-lg px-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ProductMark product={item.product!} small />
                    <span className="min-w-0">
                      <span className="block font-semibold">{item.title}</span>
                      {notes[item.product!.slug] && (
                        <span className="block text-sm text-muted-foreground">
                          {notes[item.product!.slug]}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <WorksTogether chosen={chosen} title="How they work together" className="mt-5 border-t pt-4" />
    </section>
  );
}
