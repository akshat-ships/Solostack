import { Check } from "lucide-react";
import type { MarketingAuthState } from "@/features/marketing/types";
import { productEntry } from "@/features/products/destination";
import { Crew } from "@/features/crew/crew";
import { PasteBox } from "./paste-box";

const found = [
  ["Read the chat you pasted", "They say it is “with approvals”"],
  ["Found the blocker", "Nobody has named the approver"],
];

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
      <div className="relative mb-6 rounded-band bg-crew-collectant-tint/50 p-5 sm:p-9">
        <div className="rounded-tile border bg-card p-5 text-sm shadow-xl shadow-foreground/10 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <p>
              <strong className="text-lg font-semibold">Aster House</strong>
              <span className="block text-muted-foreground">Winter launch, 11 days late</span>
            </p>
            <p className="font-display text-2xl font-extrabold tabular-nums tracking-tight">₹15,000</p>
          </div>
          <ul className="mt-4 space-y-3 border-t pt-4">
            {found.map(([title, text]) => (
              <li key={title} className="flex gap-2.5">
                <span className="grid size-[22px] shrink-0 place-items-center rounded-full bg-crew-collectant-tint text-crew-collectant-ink">
                  <Check className="size-3" strokeWidth={3} aria-hidden />
                </span>
                <span>
                  <strong className="font-semibold">{title}</strong>
                  <span className="block text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-2xl bg-muted px-4 py-3.5">
            <p className="font-semibold text-muted-foreground">Ready for your yes</p>
            <p className="mt-1">
              ₹15,000 is still open on my side. Could you tell me who is approving it, and when I should
              expect it?
            </p>
          </div>
          <div className="mt-4 flex items-center gap-2 font-semibold" aria-hidden>
            <span className="rounded-full bg-primary px-4 py-2 text-primary-foreground">Approve</span>
            <span className="rounded-full border px-4 py-2">Edit</span>
          </div>
        </div>
        <p className="mt-3 text-sm text-crew-collectant-ink">A made-up example</p>
        <Crew
          pose="collectant-work"
          className="absolute -bottom-9 -right-1.5 h-32 w-[120px] sm:h-40 sm:w-[150px]"
        />
      </div>
    </section>
  );
}
