import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getBusinessProfile } from "@/features/onboarding/server";
import { OnboardingShell } from "@/features/onboarding/components/onboarding-shell";
import { OnboardingCelebration } from "@/features/onboarding/components/onboarding-celebration";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";

export const metadata = { title: "You're all set" };

export default async function OnboardingDonePage() {
  const profile = await getBusinessProfile();
  if (!profile) redirect(AUTH_LOGIN_ROUTE);
  // If the user reaches /done before actually completing, send them back.
  if (!profile.onboardingCompleted) {
    redirect("/onboarding");
  }

  return (
    <OnboardingShell
      currentStep="done"
      hideProgress
      title="Your workspace is ready"
      description={
        (profile.businessName ?? profile.legalName ?? profile.fullName) +
        (profile.gstRegistered ? ", GSTIN " + profile.gstin : ", billing without GST")
      }
    >
      <div className="flex flex-wrap gap-2.5">
        <Button asChild size="lg">
          <Link href="/dashboard/invoices/new">Send your first invoice</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/dashboard">Go to my home</Link>
        </Button>
      </div>
      <OnboardingCelebration />
    </OnboardingShell>
  );
}
