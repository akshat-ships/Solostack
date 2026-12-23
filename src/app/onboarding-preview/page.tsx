import { notFound } from "next/navigation";
import { BusinessSetup } from "@/features/onboarding/components/business-setup";
import { FirstQuestion } from "@/features/onboarding/components/first-question";
import type { BusinessProfile } from "@/features/onboarding/types";

export const metadata = { title: "Setup preview", robots: { index: false } };

// Fictional data, development only. `?view=setup` shows the business details form.
export default async function OnboardingPreview({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { view } = await searchParams;
  return (
    <div data-surface="workspace" className="min-h-dvh bg-card text-foreground">
      {view === "setup" ? (
        <BusinessSetup
          profile={{ fullName: "Riya Sharma", persona: null, gstRegistered: false } as BusinessProfile}
        />
      ) : (
        <FirstQuestion />
      )}
    </div>
  );
}
