"use client";
import { useState } from "react";
import type { BusinessProfile } from "../types";
import { InvoicePreview, type SetupDraft } from "./invoice-preview";
import { OnboardingShell } from "./onboarding-shell";
import { QuickSetupForm } from "./quick-setup-form";

export function BusinessSetup({
  profile,
  target,
}: {
  profile: BusinessProfile;
  target?: { name: string; href: string };
}) {
  const [draft, setDraft] = useState<SetupDraft>({
    name: profile.businessName || profile.legalName || profile.fullName || "",
    city: profile.city ?? "",
    gst: profile.gstRegistered,
    gstin: profile.gstin ?? "",
  });
  return (
    <OnboardingShell
      currentStep="business"
      hideProgress
      title="Whose name goes on the invoice?"
      description={
        (target ? target.name + " needs a few details first. " : "") +
        "You can change these details later in Settings."
      }
      leave={{ href: "/dashboard/products", label: "Finish later" }}
      aside={<InvoicePreview draft={draft} />}
    >
      <QuickSetupForm profile={profile} destination={target?.href} onDraft={setDraft} />
    </OnboardingShell>
  );
}
