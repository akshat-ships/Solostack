import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireProductWorkspace } from "@/features/onboarding/server";
import { ACCOUNTANT_HOME } from "@/features/organizations/accountant-access";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { getCurrentSubscription } from "@/features/subscription/server";
import { DashboardSupportLayer } from "@/features/support/dashboard-support";

// Keep the two membership boundaries in separate layouts. Next reuses layouts
// on navigation, so a pathname check at first render cannot protect sibling routes.
export async function ProductShell({
  children,
  allowAccountant = false,
}: {
  children: React.ReactNode;
  allowAccountant?: boolean;
}) {
  const [{ currentOrgId, ...profile }, subscription] = await Promise.all([
    requireProductWorkspace(),
    getCurrentSubscription(),
  ]);
  const role = await getCurrentOrgRole();
  const accountant = role === "accountant";
  if (accountant && !allowAccountant) redirect(ACCOUNTANT_HOME);
  if (!role) throw new Error("Workspace membership is unavailable.");
  return (
    <DashboardShell
      profile={profile}
      subscription={subscription}
      currentOrgId={currentOrgId}
      accountant={accountant}
      standalone={!accountant}
    >
      {children}
      <DashboardSupportLayer identity={{ plan: subscription?.plan ?? "free" }} />
    </DashboardShell>
  );
}
