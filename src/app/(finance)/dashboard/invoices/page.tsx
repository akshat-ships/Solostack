import { InvoicesListView } from "@/features/invoices/components/invoices-list-view";
import { listInvoices, nextInvoiceNumber } from "@/features/invoices/server";
import { listClients } from "@/features/clients/server";
import { listProjects } from "@/features/projects/server";
import Link from "next/link";
import { getBusinessProfile } from "@/features/onboarding/server";
import { businessSetupTarget } from "@/features/products/destination";
import { invoiceAccess } from "@/features/invoices/access";
import { redirect } from "next/navigation";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { listPendingClaims } from "@/features/invoices/payment-claims/server";

export const metadata = { title: "Invoices" };
export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  const profile = await getBusinessProfile();
  if (!profile) redirect(AUTH_LOGIN_ROUTE);

  const [invoices, clients, projects, nextNumber, role, claims] = await Promise.all([
    listInvoices({ limit: 200 }),
    listClients({ limit: 200 }),
    listProjects({ limit: 200 }),
    nextInvoiceNumber(profile.userId),
    getCurrentOrgRole(),
    listPendingClaims(),
  ]);

  const access = invoiceAccess(role, profile.onboardingCompleted);
  const needsSetup = access === "setup" && invoices.length > 0;
  return (
    <div className="space-y-4">
      {needsSetup && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card px-4 py-2 text-sm">
          <p>Finish your business details to create, update or send invoices.</p>
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
            href={businessSetupTarget("/dashboard/invoices")}
          >
            Finish setup
          </Link>
        </div>
      )}
      <InvoicesListView
        invoices={invoices}
        clients={clients}
        projects={projects}
        nextInvoiceNumber={nextNumber.formatted}
        readOnly={access === "read" || needsSetup}
        pendingClaims={claims.map((c) => ({
          invoiceId: c.invoice_id,
          amount: Number(c.amount),
          currency: c.currency,
        }))}
      />
    </div>
  );
}
