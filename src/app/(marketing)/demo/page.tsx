import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { env } from "@/config/env";
import { getMarketingAuthState } from "@/features/marketing/auth-state";
import { demoSteps } from "@/features/deals/demo";
import { productEntry } from "@/features/products/destination";
import { Walkthrough } from "@/components/marketing/home/walkthrough";

export const metadata = {
  title: "Try Collectant",
  description:
    "Follow a fictional ₹35,000 campaign from an overdue fee through a payment promise to the final credit.",
  alternates: { canonical: "/demo" },
};
export default async function DemoPage() {
  const videoUrl = toVideoEmbedUrl(env.demoVideoUrl);
  const { isAuthenticated } = await getMarketingAuthState();
  return (
    <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-20">
      <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <p className="font-mono text-xs font-medium uppercase tracking-widest text-info-strong">
            Interactive demo
          </p>
          <h1 className="mt-5 font-display text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
            Follow a ₹35,000 fee from overdue to paid.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
            Try a partial payment, a missed promise and a final credit. This fictional case resets on
            refresh. Nothing is sent or saved.
          </p>
          <Link
            href="/products/collectant"
            className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-info-strong"
          >
            About Collectant <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="min-w-0 lg:col-span-7">
          <Walkthrough steps={demoSteps()} />
        </div>
      </div>
      <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t py-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          Ready to track your own payment?
        </h2>
        <Button asChild size="lg">
          <Link href={productEntry("/dashboard/collectant", isAuthenticated)}>
            {isAuthenticated ? "Open Collectant" : "Start with Collectant"}
            <ArrowRight />
          </Link>
        </Button>
      </div>
      {videoUrl && (
        <div className="mx-auto max-w-3xl">
          <div className="overflow-hidden rounded-lg border bg-card shadow-xl">
            <div className="relative aspect-video">
              <iframe
                src={videoUrl}
                title="Stackivo 90-second product demo"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="absolute inset-0 h-full w-full"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function toVideoEmbedUrl(value: string): string {
  if (!value) return "";

  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");

    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : "";
    }

    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = url.pathname.startsWith("/shorts/")
        ? url.pathname.split("/")[2]
        : url.pathname.startsWith("/embed/")
          ? url.pathname.split("/")[2]
          : url.searchParams.get("v");
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : "";
    }

    if (host === "loom.com") {
      const match = url.pathname.match(/\/(?:share|embed)\/([a-zA-Z0-9]+)/);
      return match ? `https://www.loom.com/embed/${match[1]}` : "";
    }
  } catch {
    return "";
  }

  return "";
}
