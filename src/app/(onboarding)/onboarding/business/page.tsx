import { requireMidOnboarding } from "@/features/onboarding/server";
import { OnboardingShell } from "@/features/onboarding/components/onboarding-shell";
import { QuickSetupForm } from "@/features/onboarding/components/quick-setup-form";

export const metadata = { title: "Set up your account" };

/**
 * New signups land here, and this is the only onboarding screen (v3).
 * Signature, payment details and invoice defaults are asked when the first
 * invoice needs them, not up front.
 */
export default async function OnboardingBusinessPage() {
  const profile = await requireMidOnboarding("/onboarding/business");
  return (
    <OnboardingShell
      currentStep="business"
      hideProgress
      title="Let's get your invoices right"
      description="Three quick answers and you're in. Stackivo sets itself up around your kind of work."
    >
      <QuickSetupForm profile={profile} />
    </OnboardingShell>
  );
}
