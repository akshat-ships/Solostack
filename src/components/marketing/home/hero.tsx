import type { MarketingAuthState } from "@/features/marketing/types";
import { productEntry } from "@/features/products/destination";
import { HeroCase } from "./hero-case";
import { PasteBox } from "./paste-box";

export function Hero({ authState }: { authState: MarketingAuthState }) {
  return (
    <section
      id="product"
      className="grid items-center gap-x-16 gap-y-12 lg:grid-cols-[1.05fr_1fr] lg:pt-2"
    >
      <div className="flex min-w-0 flex-col gap-5">
        <h1 className="text-balance font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-6xl">
          You did the work. Let’s get you paid.
        </h1>
        <p className="max-w-[500px] text-pretty text-lg text-muted-foreground">
          Collectant helps you find out why your client hasn’t paid, prepares the right follow-up, and
          shows it to you before anyone else.
        </p>
        <PasteBox href={productEntry("/dashboard/collectant", authState.isAuthenticated)} />
      </div>
      <HeroCase />
    </section>
  );
}
