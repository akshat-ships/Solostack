import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireOnboarded } from "@/features/onboarding/server";
import { getCurrentSubscription } from "@/features/subscription/server";
import { DashboardSupportLayer } from "@/features/support/dashboard-support";
import { OnboardingTour } from "@/features/onboarding/components/onboarding-tour";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { ACCOUNTANT_HOME, accountantCanOpen } from "@/features/organizations/accountant-access";

/**
 * Dashboard group layout.
 *
 * Runs `requireOnboarded()` on every dashboard request:
 *   - Unauthenticated → redirected to /login by middleware before we hit RSC.
 *   - Authenticated but mid-onboarding → redirected to the persisted step.
 *   - Authenticated + onboarded → rendered through the dashboard shell.
 *
 * Now requires an active organization context (currentOrgId).
 *
 * Mounts the first-party live chat widget once for the whole authenticated
 * surface (see DashboardSupportLayer).
 */
export default async function DashboardGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [onboarded, subscription] = await Promise.all([
    requireOnboarded(),
    getCurrentSubscription(),
  ]);

  const { currentOrgId, ...profile } = onboarded;

  // Accountants (Track 1.8) only get the money side; RLS (0109) enforces the
  // same boundary, this just avoids showing them empty pages.
  const role = currentOrgId ? await getCurrentOrgRole() : null;
  const accountant = role === "accountant";
  if (accountant) {
    const pathname = (await headers()).get("x-pathname") ?? "";
    if (pathname.startsWith("/dashboard") && !accountantCanOpen(pathname)) redirect(ACCOUNTANT_HOME);
  }

  return (
    <DashboardShell profile={profile} subscription={subscription} currentOrgId={currentOrgId} accountant={accountant}>
      {children}
      <DashboardSupportLayer identity={{ plan: subscription?.plan ?? "free" }} />
      {!accountant && <OnboardingTour done={profile.tourCompleted} />}
    </DashboardShell>
  );
}
