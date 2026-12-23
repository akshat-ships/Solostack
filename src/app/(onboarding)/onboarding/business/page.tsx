import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { redirect } from "next/navigation";
import { lookup } from "@/features/products/catalog";
import { ProductMark } from "@/features/products/mark";
import { offersBusinessSetup, standaloneTarget, productChoice } from "@/features/products/destination";
import { requireMidOnboarding } from "@/features/onboarding/server";
import { OnboardingShell } from "@/features/onboarding/components/onboarding-shell";
import { QuickSetupForm } from "@/features/onboarding/components/quick-setup-form";

export const metadata = { title: "Set up your account" };

/**
 * New signups land here, and this is the only onboarding screen (v3).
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
  const collectant = lookup("collectant")!;
  return (
    <OnboardingShell
      currentStep="business"
      hideProgress
      title={target ? "Set up " + target.name : "Set up your workspace"}
      description="These details are used for your business profile and invoices. You can update them in Settings."
      beforeForm={
        <Link
          href={collectant.href}
          className="flex min-h-11 items-center gap-3 rounded-lg border bg-card p-4 hover:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ProductMark product={collectant} small />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Go straight to Collectant</span>
            <span className="block text-sm text-muted-foreground">
              Track unpaid work now. Finish business setup later.
            </span>
          </span>
          <ArrowRight className="size-4 text-primary" />
        </Link>
      }
    >
      <QuickSetupForm profile={profile} destination={target?.href} />
    </OnboardingShell>
  );
}
