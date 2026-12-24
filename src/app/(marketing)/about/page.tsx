import type { Metadata } from "next";
import { CrewBand, SiteHeader, SitePage, siteHeading } from "@/components/marketing/site";
import { LiveCrew } from "@/features/crew/live-crew";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "About Stackivo",
  description:
    "A small team in India building tools for finding work, agreeing it, doing it and being paid.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About Stackivo",
    description: "Tools for finding work, agreeing it, doing it and being paid.",
    url: `${siteConfig.url}/about`,
  },
};

export const dynamic = "force-static";

const beliefs = [
  ["India first", "Rupees, UPI, GST and the way work is agreed here, from the start."],
  ["You decide", "Agents prepare. You approve. Nothing reaches your client without you."],
  ["Your money is yours", "Clients pay your bank directly. We never hold it."],
  [
    "Your data is yours",
    "Each workspace is kept apart, and you can close your account whenever you like.",
  ],
  ["Say what we can’t do", "Some clients won’t pay. We’d rather tell you early."],
];

export default function AboutPage() {
  return (
    <SitePage>
      <section className="grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
        <SiteHeader
          title="Good work deserves to be paid for"
          lead="We’re a small team in India building the tools we wished we had: for finding work, agreeing it, doing it and being paid."
        />
        <LiveCrew
          pose="crew"
          alt="Negotiator, Ivo, Collectant and Reviewer"
          className="h-auto w-full max-w-[520px] justify-self-center"
        />
      </section>
      <section className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <h2 className={siteHeading}>Why we changed direction</h2>
        <div className="max-w-[680px] space-y-4 text-lg">
          <p>
            Stackivo began as one big workspace for freelancers. Then we asked people what hurt most.
            They didn’t say invoices or project boards. They said clients who pay late, or not at all,
            and the hours spent chasing them.
          </p>
          <p>
            So we started again from that problem. Collectant came first. The other products grew around
            it, each small enough to use alone.
          </p>
        </div>
      </section>
      <section className="space-y-6">
        <h2 className={siteHeading}>What we believe</h2>
        <dl className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {beliefs.map(([title, text]) => (
            <div key={title} className="border-t py-5">
              <dt className="text-lg font-semibold">{title}</dt>
              <dd className="mt-1.5 text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <CrewBand
        pose="ivo-wave"
        title="Help us build it"
        text="Early members talk to the people making it."
        href="/community"
        cta="Join early access"
        track="about_community"
      />
    </SitePage>
  );
}
