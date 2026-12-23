import { redirect } from "next/navigation";
import { offersBusinessSetup, standaloneTarget, productChoice } from "@/features/products/destination";
import { requireMidOnboarding } from "@/features/onboarding/server";
import { BusinessSetup } from "@/features/onboarding/components/business-setup";

export const metadata = { title: "Set up your account" };

/**
 * Asked when something needs a business identity, and the only form in setup.
 * Signature, payment details and invoice defaults are asked when the first
 * invoice needs them, not up front.
 */
export default async function OnboardingBusinessPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const target = productChoice((await searchParams).next);
  const profile = await requireMidOnboarding("/onboarding/business");
  const direct = standaloneTarget(target?.href);
  if (direct && !offersBusinessSetup(direct)) redirect(direct);
  return <BusinessSetup profile={profile} target={target} />;
}
