import * as React from "react";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";
import type { OnboardingStep } from "@/lib/supabase/types";
import { ONBOARDING_STEPS, stepIndex } from "../routes";
import { SetupHeader } from "./setup-frame";

const guide: Record<OnboardingStep, [CrewPose, string]> = {
  business: [
    "ivo-paper",
    "Just the basics. Bank details and a signature can wait until your first invoice.",
  ],
  gst: ["ivo-think", "Not sure? If nobody ever gave you a GSTIN, you’re not registered."],
  invoice: ["ivo-paper", "These fill in every new invoice. You can change them on any one."],
  signature: ["ivo-paper", "This is how your name will look when you sign."],
  first_client: ["ivo-point", "One client is enough to start."],
  done: ["ivo-cheer", "All done. That’s the last of the setup."],
};

/** One setup step: the form on the left, Ivo and an optional preview on the right. */
export function OnboardingShell({
  currentStep,
  title,
  description,
  hideProgress = false,
  leave,
  aside,
  children,
}: {
  currentStep: OnboardingStep;
  /** Single-screen flow has no steps to show. */
  hideProgress?: boolean;
  title: string;
  description?: string;
  leave?: { href: string; label: string };
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [pose, say] = guide[currentStep];
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="px-4 py-3 sm:px-8 lg:px-12">
        <SetupHeader
          step={hideProgress ? undefined : stepIndex(currentStep) + 1}
          of={hideProgress ? undefined : ONBOARDING_STEPS.length}
          leave={leave}
        />
        <main className="mx-auto max-w-[640px] space-y-7 py-8 lg:py-12">
          <div className="space-y-2">
            <h1 className="text-balance font-display text-3xl font-extrabold tracking-tight">{title}</h1>
            {description && <p className="text-pretty text-muted-foreground">{description}</p>}
          </div>
          {children}
        </main>
      </div>
      <aside className="border-t bg-background p-5 sm:p-10 lg:border-l lg:border-t-0">
        <div className="mx-auto flex max-w-[460px] flex-col gap-6 lg:sticky lg:top-24">
          <div className="flex items-center gap-4">
            <LiveCrew pose={pose} className="size-24" />
            <p className="rounded-2xl border bg-card px-4 py-3">{say}</p>
          </div>
          {aside}
        </div>
      </aside>
    </div>
  );
}
