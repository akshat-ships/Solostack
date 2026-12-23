import * as React from "react";
import { OnboardingProgress } from "./onboarding-progress";
import type { OnboardingStep } from "@/lib/supabase/types";

/**
 * Shared layout for every onboarding step page.
 *
 * One-screen flow (v3) for new signups; older two-step pages reuse it. Designed to feel like a premium welcome
 * experience, not a feature-list form. Clean, calm, focused.
 */
export function OnboardingShell({
  currentStep,
  title,
  description,
  hideProgress = false,
  beforeForm,
  children,
}: {
  currentStep: OnboardingStep;
  /** Single-screen flow has no steps to show. */
  hideProgress?: boolean;
  beforeForm?: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-7 sm:space-y-9">
      {hideProgress ? null : <OnboardingProgress currentStep={currentStep} />}

      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>

      {beforeForm}
      <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-8">{children}</div>
    </div>
  );
}
