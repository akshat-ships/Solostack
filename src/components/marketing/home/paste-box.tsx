"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { keepPaste } from "@/features/deals/paste-handoff";

export function PasteBox({ href }: { href: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  return (
    <form
      className="flex max-w-xl flex-col gap-2.5 rounded-tile border border-input p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        keepPaste(text);
        router.push(href);
      }}
    >
      <label htmlFor="last-said" className="px-1 text-sm font-semibold">
        What did they last say to you?
      </label>
      <textarea
        id="last-said"
        rows={2}
        maxLength={4000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="It is with approvals. Will update you."
        aria-describedby="last-said-note"
        className="resize-none rounded-lg bg-muted px-3.5 py-3 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Button type="submit" size="lg" data-cta="hero_primary">
          Find what’s blocking it
        </Button>
        <Link
          href="/demo"
          data-cta="hero_demo"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-info-strong underline underline-offset-4"
        >
          Try a sample case first
        </Link>
      </div>
      <p id="last-said-note" className="px-1 text-sm text-muted-foreground">
        You’ll need an account. Your words stay in this browser tab until you use them.
      </p>
    </form>
  );
}
