"use client";
import Link from "next/link";
import { useProfile } from "@/features/profile/context";
import { lookup, type Slug } from "./catalog";
import { invoiceForClient } from "./destination";
import { ProductMark } from "./mark";
import { useChosen } from "./workspace-menu";

/** Starts work for one client in any product the person uses, with the client filled in. */
export function ClientStart({
  id,
  name,
  canOpenDeals,
}: {
  id: string;
  name: string;
  canOpenDeals: boolean;
}) {
  const { profile } = useProfile();
  const chosen = useChosen(profile?.persona ?? null);
  const starts = (
    [
      ["proposals", "Proposal", "/dashboard/proposals/new?client=" + id],
      ["contracts", "Agreement", "/dashboard/contracts/new?client=" + id],
      ["meetings", "Call", "/dashboard/meetings/new?clientId=" + id],
      ["welcome", "Welcome guide", "/dashboard/welcome/new?clientId=" + id],
      ["invoices", "Invoice", invoiceForClient(id)],
      ["collectant", "Track a late payment", "/dashboard/collectant?client=" + id],
    ] satisfies [Slug, string, string][]
  ).filter(([slug]) => (slug === "collectant" ? canOpenDeals : chosen.includes(slug)));
  if (!starts.length) return null;
  return (
    <section aria-labelledby="client-start" className="rounded-2xl border bg-card p-5 sm:px-6">
      <h2 id="client-start" className="section-title">
        Start something for {name}
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Uses the products in your menu, with this client already filled in.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {starts.map(([slug, label, href]) => (
          <Link
            key={slug}
            href={href}
            prefetch={false}
            className="flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 font-semibold transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ProductMark product={lookup(slug)!} small />
            {label}
          </Link>
        ))}
      </div>
    </section>
  );
}
