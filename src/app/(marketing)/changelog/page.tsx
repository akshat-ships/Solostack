import type { Metadata } from "next";
import { CrewBand, SiteHeader, SitePage } from "@/components/marketing/site";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "What's new in Stackivo · Changelog",
  description:
    "Every shipped feature, fix, and improvement to Stackivo. Updated when we ship — usually weekly.",
  alternates: { canonical: "/changelog" },
  openGraph: {
    title: "Stackivo changelog",
    description: "Every shipped feature, fix, and improvement.",
    url: `${siteConfig.url}/changelog`,
  },
};

export const dynamic = "force-static";

/**
 * Public changelog. Hand-curated for now — when ship velocity grows,
 * migrate to a `platform_settings` row or a small CMS.
 *
 * Convention:
 *   - "added" / "improved" / "fixed" tags
 *   - Newest at the top
 *   - Date format: YYYY-MM-DD
 */
interface Entry {
  date: string;
  items: Array<{
    tag: "added" | "improved" | "fixed" | "shipped";
    text: string;
  }>;
}

const ENTRIES: Entry[] = [
  {
    date: "2026-05-14",
    items: [
      {
        tag: "shipped",
        text: "Live chat and tickets, answered in the app and by email",
      },
    ],
  },
  {
    date: "2026-05-07",
    items: [
      {
        tag: "shipped",
        text: "Emails when an invoice is sent, paid or late",
      },
      { tag: "improved", text: "The dashboard opens faster" },
      { tag: "fixed", text: "GST for clients in another state" },
    ],
  },
  {
    date: "2026-04-25",
    items: [
      { tag: "shipped", text: "Pulse: revenue, top clients and time" },
    ],
  },
];

const LABELS: Record<Entry["items"][number]["tag"], string> = {
  shipped: "New",
  added: "New",
  improved: "Better",
  fixed: "Fixed",
};

export default function ChangelogPage() {
  return (
    <SitePage>
      <div className="space-y-9">
        <SiteHeader title="What’s new" lead="The changes you’ll notice, newest first." />
        <div className="max-w-[860px]">
          {ENTRIES.map((entry) => (
            <section
              key={entry.date}
              className="grid gap-x-10 gap-y-3 border-t py-7 sm:grid-cols-[170px_1fr]"
            >
              <h2 className="font-sans text-base font-semibold tracking-normal">
                {formatDate(entry.date)}
              </h2>
              <ul className="space-y-3.5">
                {entry.items.map((item) => (
                  <li key={item.text} className="flex items-start gap-3.5">
                    <span
                      className={
                        "w-16 shrink-0 rounded-full py-1 text-center text-xs font-semibold " +
                        (LABELS[item.tag] === "New"
                          ? "bg-success-subtle text-success-strong"
                          : "bg-muted text-muted-foreground")
                      }
                    >
                      {LABELS[item.tag]}
                    </span>
                    {item.text}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <CrewBand
        pose="ivo-think"
        title="Missing something?"
        text="Tell us what would help. We read every message."
        href="/contact"
        cta="Contact us"
        track="changelog_contact"
      />
    </SitePage>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
