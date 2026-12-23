import { businessSetupTarget, productChoice, standaloneTarget } from "@/features/products/destination";
import { redirect } from "next/navigation";
import { getBusinessProfile, requireMidOnboarding } from "@/features/onboarding/server";
import { FirstQuestion } from "@/features/onboarding/components/first-question";
import { ONBOARDING_BASE, pathForStep } from "@/features/onboarding/routes";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";

export const metadata = { title: "Welcome" };

/**
 * `/onboarding` is the entry point. Someone who already chose a product goes
 * straight to it, someone part-way through resumes, and everyone else is asked
 * what would help first.
 */
export default async function OnboardingIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const target = productChoice((await searchParams).next);
  const profile = await getBusinessProfile();
  if (!profile) redirect(AUTH_LOGIN_ROUTE);
  if (profile.onboardingCompleted || standaloneTarget(target?.href))
    redirect(target?.href ?? "/dashboard");
  if (profile.onboardingStep !== "business") redirect(pathForStep(profile.onboardingStep));
  if (target) redirect(businessSetupTarget(target.href));
  // Sends an invited client back to their portal instead.
  await requireMidOnboarding(ONBOARDING_BASE);
  return <FirstQuestion />;
}
