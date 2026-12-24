import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";
import { cn } from "@/lib/utils";

/** Shared layout for the public website: one 1200px column, open spacing. */
export function SitePage({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "scroll-rise mx-auto flex w-full max-w-[1240px] flex-col gap-16 px-5 pb-6 pt-8 text-base sm:gap-20 sm:pt-12",
        className,
      )}
    >
      {children}
    </div>
  );
}

export const siteTitle =
  "text-balance font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.035em] sm:text-5xl";
export const siteHeading =
  "text-balance font-display text-3xl font-extrabold leading-tight tracking-[-0.035em]";
export const siteLink =
  "inline-flex min-h-11 items-center gap-2 font-semibold text-info-strong underline-offset-4 hover:underline";

export function SiteHeader({
  title,
  lead,
  children,
}: {
  title: React.ReactNode;
  lead?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3.5">
      <h1 className={cn(siteTitle, "max-w-[820px]")}>{title}</h1>
      {lead && <p className="max-w-[660px] text-pretty text-lg text-muted-foreground">{lead}</p>}
      {children}
    </header>
  );
}

/** A left heading with ruled answers on the right. */
export function RuledSection({
  title,
  items,
  id,
}: {
  title: React.ReactNode;
  items: { title: React.ReactNode; text: React.ReactNode }[];
  id?: string;
}) {
  return (
    <section id={id} className="grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_2fr] lg:gap-12">
      <h2 className={siteHeading}>{title}</h2>
      <dl>
        {items.map((item, i) => (
          <div key={i} className="border-t py-5">
            <dt className="text-xl font-semibold leading-snug">{item.title}</dt>
            <dd className="mt-1.5 text-muted-foreground">{item.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Closing band: a character, one line and one action. */
export function CrewBand({
  pose,
  title,
  text,
  href,
  cta,
  track,
}: {
  pose: CrewPose;
  title: string;
  text: string;
  href: string;
  cta: string;
  track?: string;
}) {
  return (
    <section className="flex flex-wrap items-center gap-x-7 gap-y-5 rounded-band bg-muted p-6 sm:p-9">
      <LiveCrew pose={pose} className="h-[104px] w-[104px]" />
      <div className="min-w-0 flex-[1_1_280px]">
        <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
        <p className="mt-1.5 text-muted-foreground">{text}</p>
      </div>
      <Button asChild size="lg">
        <Link href={href} data-cta={track}>
          {cta}
        </Link>
      </Button>
    </section>
  );
}

export const pill =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-input bg-card px-4 text-sm font-semibold transition-colors hover:border-foreground/40 aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
