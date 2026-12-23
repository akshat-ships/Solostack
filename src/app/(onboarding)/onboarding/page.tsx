import { businessSetupTarget, productChoice, standaloneTarget } from "@/features/products/destination";
import { redirect } from "next/navigation";
import { getBusinessProfile } from "@/features/onboarding/server";
import { pathForStep } from "@/features/onboarding/routes";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";

/**
 * `/onboarding` — entry point. Resolves the persisted current step and
 * redirects to it so the user can resume after a refresh / re-login.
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
  if (target && profile.onboardingStep === "business") redirect(businessSetupTarget(target.href));
  redirect(pathForStep(profile.onboardingStep));
}
