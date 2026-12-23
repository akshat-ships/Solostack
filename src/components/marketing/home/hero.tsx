import Link from "next/link";
import { ArrowRight, CirclePlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MarketingAuthState } from "@/features/marketing/types";
import { productEntry } from "@/features/products/destination";
import { RecoverySample } from "./recovery-sample";

export function Hero({ authState }: { authState: MarketingAuthState }) {
  return (
    <section id="product" className="relative isolate overflow-hidden border-b">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_82%_52%,hsl(var(--accent)),transparent_65%)]"
      />
      <div className="mx-auto grid max-w-7xl items-center gap-y-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-12 lg:py-24">
        <div className="min-w-0 lg:col-span-6 lg:pr-10">
          <div className="flex items-center gap-3 text-sm font-semibold text-info-strong">
            <span className="h-px w-8 bg-primary" />
            Payment recovery for independent work
          </div>
          <h1 className="mt-6 text-balance font-display text-4xl font-semibold leading-[1.07] tracking-[-0.05em] sm:text-6xl lg:text-5xl xl:text-6xl">
            Spend less time <span className="text-primary">chasing payments.</span>
          </h1>
          <p className="mt-6 max-w-lg text-pretty text-lg leading-relaxed text-muted-foreground">
            Collectant helps creators, freelancers and studios track unpaid work, spot payment delays
            and follow up with the right person.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-12 px-6 text-base">
              <Link
                href={productEntry("/dashboard/collectant", authState.isAuthenticated)}
                data-cta="hero_primary"
              >
                {authState.isAuthenticated ? "Open Collectant" : "Start with Collectant"}
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 bg-card px-5 text-base">
              <Link href="/demo" data-cta="hero_demo">
                Try the demo <CirclePlay />
              </Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Start from a chat, an agency email or an invoice.
          </p>
        </div>
        <div className="relative mx-auto w-full max-w-xl lg:col-span-6 lg:pl-4">
          <div
            aria-hidden
            className="absolute -inset-x-12 -inset-y-8 -z-10 hidden bg-[radial-gradient(hsl(var(--primary)/0.18)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:radial-gradient(ellipse,black_50%,transparent_76%)] sm:block"
          />
          <RecoverySample />
        </div>
      </div>
    </section>
  );
}
