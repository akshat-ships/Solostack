import type { Metadata } from "next";
import Link from "next/link";
import { ContactLayout } from "@/components/marketing/contact-page";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { env } from "@/config/env";

export const metadata: Metadata = {
  title: "Book a call",
  description:
    "Book a 30-minute call with the Stackivo team. Chat through your freelance setup, GST workflow, or anything you'd like to see in the product.",
  alternates: { canonical: "/talk" },
  openGraph: {
    title: "Talk to the Stackivo team",
    description: "Book a 30-minute call. Free. India-friendly hours (IST).",
    url: `${siteConfig.url}/talk`,
  },
};

export const dynamic = "force-static";

export default function TalkPage() {
  const calUrl = env.calComUrl;
  return (
    <ContactLayout current="call">
      <div>
        <h2 className="font-sans text-lg font-semibold tracking-normal">A 30-minute call</h2>
        <p className="mt-1.5 text-muted-foreground">
          Where you are today, what’s missing, and whether Stackivo fits. If it doesn’t, we’ll say so.
        </p>
      </div>
      {calUrl ? (
        <div>
          <iframe
            src={calUrl}
            title="Book a 30-minute call with the Stackivo team"
            className="h-[720px] w-full rounded-2xl border"
            loading="lazy"
          />
          <p className="mt-3 text-sm text-muted-foreground">
            Booking runs on Cal.com. Times show in your own timezone.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-2xl bg-muted p-5">
          <p>
            <strong className="font-semibold">Online booking isn’t open yet.</strong> Send us a message
            with two times that suit you and we’ll reply by email.
          </p>
          <Button asChild size="lg">
            <Link href="/contact">Send a message</Link>
          </Button>
        </div>
      )}
    </ContactLayout>
  );
}
