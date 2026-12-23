import * as React from "react";
import Link from "next/link";
import { LegalToc } from "./legal-toc";
import { pill, siteTitle } from "./site";

/**
 * Small reusable shell for legal / about / contact-style prose pages.
 * Centred, narrow column, consistent vertical rhythm across all
 * non-product marketing surfaces.
 *
 * Pass `toc` to opt in to the wider layout with a sticky, auto-generated
 * table of contents on the left (used for the long-form legal documents —
 * privacy, terms, refund policy, security). Pages that don't pass it keep
 * the original narrow single-column look untouched.
 */
export function ProsePage({
  title,
  lead,
  eyebrow,
  badge,
  toc = false,
  tabs,
  children,
}: {
  title: string;
  lead?: React.ReactNode;
  /** Optional small metadata block rendered ABOVE the H1
   *  (e.g. blog category + reading time + date). */
  eyebrow?: React.ReactNode;
  /** Optional small pill rendered above the H1 — e.g. "Updated 1 Jan 2026". */
  badge?: React.ReactNode;
  /** Render a sticky auto-generated table of contents beside the prose. */
  toc?: boolean;
  /** Sibling pages, such as the three legal documents. */
  tabs?: { label: string; href: string; current?: boolean }[];
  children: React.ReactNode;
}) {
  // Static id is safe here: ProsePage renders once per page, and this
  // component is a Server Component (no hooks allowed) — only LegalToc,
  // which reads this id back out of the DOM, is a Client Component.
  const contentId = "legal-prose-content";

  const prose = (
    <div>
      {eyebrow ? <div className="mb-4">{eyebrow}</div> : null}
      {badge ? <div className="mb-4">{badge}</div> : null}
      <h1 className={siteTitle}>
        {title}
      </h1>
      {lead ? (
        <p className="mt-4 text-pretty text-lg text-muted-foreground">
          {lead}
        </p>
      ) : null}
      <div
        id={contentId}
        className="prose-stackivo mt-10 space-y-5 text-base leading-7 text-foreground [&_h2]:scroll-mt-24 [&_h2]:mb-3 [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-tight [&_h2:first-child]:mt-0 [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:font-sans [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:tracking-normal [&_p]:text-muted-foreground [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-muted-foreground [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:text-muted-foreground [&_li]:my-1 [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:opacity-80"
      >
        {children}
      </div>
    </div>
  );

  const nav = tabs && (
    <nav aria-label="Related pages" className="mb-8 flex flex-wrap gap-2">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.current ? "page" : undefined}
          className={pill}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );

  if (!toc) {
    return (
      <div className="mx-auto w-full max-w-[1240px] px-5 pt-8 sm:pt-12">
        {nav}
        <div className="mx-auto max-w-[700px]">{prose}</div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-5 pt-8 sm:pt-12">
      {nav}
      {/* Not `items-start`: the aside must stretch so the sticky list can travel. */}
      <div className="lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-16">
        <LegalToc contentId={contentId} />
        <div className="max-w-[700px]">{prose}</div>
      </div>
    </div>
  );
}
