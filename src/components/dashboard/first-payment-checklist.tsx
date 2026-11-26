import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActivationState } from "@/features/dashboard/server";
import type { Persona } from "@/features/onboarding/types";

/**
 * The new user's only job: get paid once. Shown at the top of the dashboard
 * until the first invoice is sent, then gone for good. Every tick comes from
 * real data (not a "visited" flag), so it can't claim work is left that's done.
 */
export function FirstPaymentChecklist({
  state,
  persona = null,
}: {
  state: ActivationState;
  persona?: Persona | null;
}) {
  if (state.activated) return null;

  const creator = persona === "creator";
  const steps: Array<{
    key: string;
    title: string;
    body: string;
    done: boolean;
    href: string;
    cta: string;
    optional?: boolean;
  }> = [
    {
      key: "setup",
      title: "Set up your business",
      body: "Done — your name and GST status are on every invoice.",
      done: true,
      href: "/dashboard/settings/company",
      cta: "Edit",
    },
    {
      key: "invoice",
      title: creator ? "Invoice your first brand deal" : "Create your first invoice",
      body: creator
        ? "Add the brand as a client and bill the deliverables. Or ask Ivo: “invoice Mamaearth ₹40,000 for 2 reels”."
        : "Pick a client, add the work and the amount. Or ask Ivo: “invoice Asha ₹25,000 for logo design”.",
      done: state.hasInvoice,
      href: state.draftId ? `/dashboard/invoices/${state.draftId}` : "/dashboard/invoices/new",
      cta: state.draftId ? "Open draft" : "Create invoice",
    },
    {
      key: "pay",
      title: "Tell clients how to pay you",
      body: creator
        ? "Add your UPI ID so the brand can pay from the invoice link. Money goes straight to you."
        : "Add your UPI ID so the invoice link shows a pay button. Money goes straight to you.",
      done: state.paymentReady,
      href: "/dashboard/settings/payments",
      cta: "Add UPI",
    },
    {
      key: "send",
      title: "Send it",
      body: "Your client gets a link to view and pay. Stackivo reminds them if it's late.",
      done: false,
      href: state.draftId ? `/dashboard/invoices/${state.draftId}` : "/dashboard/invoices/new",
      cta: "Send",
    },
  ];
  if (persona === "agency") {
    steps.splice(1, 0, {
      key: "team",
      title: "Invite your team",
      body: "Teammates get their own login in your workspace. You can do this any time.",
      done: state.teamSize > 1,
      href: "/dashboard/organizations?tab=members",
      cta: "Invite",
      optional: true,
    });
  }
  const required = steps.filter((s) => !s.optional);
  const next = required.find((s) => !s.done)!;
  const doneCount = required.filter((s) => s.done).length;

  return (
    <section aria-labelledby="first-payment-title" className="rounded-lg border bg-card">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b p-5 sm:p-6">
        <div>
          <h2 id="first-payment-title" className="text-lg font-semibold tracking-tight">
            Get your first payment
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {doneCount} of {required.length} done · most people finish in under 3 minutes
          </p>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted sm:w-48" aria-hidden>
          <div className="h-full rounded-full bg-primary" style={{ width: `${(doneCount / required.length) * 100}%` }} />
        </div>
      </div>
      <ol className="divide-y">
        {steps.map((s) => {
          const isNext = s.key === next.key;
          return (
            <li key={s.key} className={cn("flex items-start gap-3 p-4 sm:px-6", isNext && "bg-primary/[0.04]")}>
              <span
                className={cn(
                  "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                  s.done ? "border-primary bg-primary text-primary-foreground" : isNext ? "border-primary text-primary" : "text-muted-foreground",
                )}
                aria-hidden
              >
                {s.done ? <Check className="h-3.5 w-3.5" /> : s.optional ? "+" : required.indexOf(s) + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-medium", s.done && "text-muted-foreground line-through decoration-muted-foreground/40")}>
                  {s.title}
                  {s.optional && !s.done ? (
                    <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">Optional</span>
                  ) : null}
                  <span className="sr-only">{s.done ? " (done)" : ""}</span>
                </p>
                {!s.done ? <p className="mt-0.5 text-sm text-muted-foreground">{s.body}</p> : null}
              </div>
              {s.optional && !s.done ? (
                <Link
                  href={s.href}
                  className="inline-flex min-h-10 shrink-0 items-center rounded-lg border px-3 text-sm font-medium transition hover:bg-accent"
                >
                  {s.cta}
                </Link>
              ) : isNext ? (
                <Link
                  href={s.href}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
                >
                  {s.cta} <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
