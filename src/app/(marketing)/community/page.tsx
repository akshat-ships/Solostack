import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CrewBand, RuledSection, SiteHeader, SitePage } from "@/components/marketing/site";

export const metadata: Metadata = {
  title: "Join the Stackivo Early Community",
  description:
    "Join Stackivo early access as a freelancer or small agency and help shape the workspace around real client work.",
  alternates: { canonical: "/community" },
};

const paths = [
  {
    title: "I work on my own",
    who: "Freelancers and creators.",
    points: [
      "Every product, in one account",
      "Agents that ask before they act",
      "A direct line to the team",
    ],
    href: "/signup?source=community&role=freelancer",
    cta: "Join as a freelancer",
  },
  {
    title: "We’re a small agency",
    who: "Up to a handful of people.",
    points: [
      "Everything a freelancer gets",
      "Your team, with their own access",
      "A setup call if you want one",
    ],
    href: "/signup?source=community&role=agency",
    cta: "Join as an agency",
  },
];
const deal = [
  { title: "What we ask", text: "Use it on real work. Tell us where it falls short." },
  { title: "What you can expect", text: "Things will change, and sometimes break. We’ll say so." },
  {
    title: "What happens to pricing",
    text: "You’ll hear about any price before it applies to you.",
  },
];

export default function CommunityPage() {
  return (
    <SitePage>
      <div className="space-y-9">
        <SiteHeader
          title="Join while it’s still being made"
          lead="Pricing is paused while a small group of freelancers and agencies uses Stackivo on real work."
        />
        <div className="grid gap-4 md:grid-cols-2">
          {paths.map((path) => (
            <article
              key={path.title}
              className="flex flex-col items-start gap-4 rounded-band border p-6 sm:p-8"
            >
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight">{path.title}</h2>
                <p className="mt-1 text-muted-foreground">{path.who}</p>
              </div>
              <ul className="space-y-2.5">
                {path.points.map((point) => (
                  <li key={point} className="flex gap-2.5">
                    <Check
                      className="mt-1 size-4 shrink-0 text-success-strong"
                      strokeWidth={3}
                      aria-hidden
                    />
                    {point}
                  </li>
                ))}
              </ul>
              <Button asChild size="lg" className="mt-auto">
                <Link href={path.href}>{path.cta}</Link>
              </Button>
            </article>
          ))}
        </div>
      </div>
      <RuledSection title="The deal" items={deal} />
      <CrewBand
        pose="ivo-think"
        title="Want to talk first?"
        text="Thirty minutes with the team, on Indian time."
        href="/talk"
        cta="Book a call"
        track="community_talk"
      />
    </SitePage>
  );
}
