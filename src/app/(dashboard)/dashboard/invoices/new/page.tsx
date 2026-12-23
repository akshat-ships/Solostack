import { redirect } from "next/navigation";
import { CreateInvoiceView } from "@/features/invoices/components/new-invoice/create-invoice-view";
import Link from "next/link";
import { invoiceClients } from "@/features/invoices/client-handoff";
import { invoiceForClient } from "@/features/products/destination";
import { listClients, getClient } from "@/features/clients/server";
import { listProjects } from "@/features/projects/server";
import { nextInvoiceNumber } from "@/features/invoices/server";
import { getUnbilledTime } from "@/features/time/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";
import { getProfile } from "@/features/profile/server";
import { isCurrentUserPaymentReady } from "@/features/billing/payment-ready";
import { hasFreelancerSignature } from "@/features/profile/signature";
import { SignatureRequiredGate } from "@/features/profile/components/signature-required-gate";
import { getBarter } from "@/features/compliance/barter/server";

export const metadata = { title: "New invoice" };
export const dynamic = "force-dynamic";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(AUTH_LOGIN_ROUTE);

  const [clients, projects, nextNumber, profile, unbilled, paymentReady] = await Promise.all([
    listClients({ limit: 200 }),
    listProjects({ limit: 200 }),
    nextInvoiceNumber(user.id),
    getProfile(),
    getUnbilledTime(),
    isCurrentUserPaymentReady(),
  ]);

  // ?barter=<id>: bill a barter deal's promotion at its fair value (Track 1.7).
  const sp = await searchParams;
  const barterId =
    typeof sp.barter === "string" && /^[0-9a-f-]{36}$/i.test(sp.barter) ? sp.barter : null;
  const barter = barterId ? await getBarter(barterId) : null;
  const barterPrefill =
    barter && !barter.invoiceId
      ? {
          barterId: barter.id,
          clientId: barter.clientId,
          description:
            `Promotional services for ${barter.brandName}${barter.deliverables ? ` — ${barter.deliverables}` : ""} (consideration in kind: ${barter.description})`.slice(
              0,
              480,
            ),
          amount: barter.fairValue,
        }
      : null;

  // A barter invoice already has its own context. Never combine two payers.
  const raw = sp.client;
  const valid = typeof raw === "string" && invoiceForClient(raw) !== "/dashboard/invoices/new";
  const choice =
    raw !== undefined && (!valid || sp.barter !== undefined)
      ? null
      : await invoiceClients(clients, valid ? raw.toLowerCase() : null, getClient);
  if (!choice) {
    return (
      <section className="max-w-lg space-y-3 rounded-lg border bg-card p-6">
        <h1 className="font-display text-xl font-semibold">Check the invoice recipient</h1>
        <p className="text-sm text-muted-foreground">
          We couldn’t confirm one client for this invoice in your current workspace. Choose a client
          again before entering billing details.
        </p>
        <Link
          href="/dashboard/clients"
          className="inline-flex min-h-11 items-center font-medium text-primary underline"
        >
          Choose a client
        </Link>
      </section>
    );
  }
  if (!hasFreelancerSignature(profile)) {
    return (
      <SignatureRequiredGate
        profile={profile}
        title="Add your signature to continue"
        description="It goes on every invoice you send. Type your name, draw it, or upload an image — it takes a few seconds."
        ctaLabel="Set up signature"
      />
    );
  }

  return (
    <CreateInvoiceView
      key={choice.selected || barterPrefill?.barterId || "new"}
      initialClientId={choice.selected}
      clients={choice.clients}
      projects={projects}
      nextInvoiceNumber={nextNumber.formatted}
      paymentReady={paymentReady}
      unbilledTime={unbilled.entries.map((e) => ({
        id: e.id,
        clientId: e.clientId,
        projectId: e.projectId,
        seconds: e.durationSeconds,
        amount: e.amount,
        startedAt: e.startedAt,
      }))}
      barterPrefill={barterPrefill}
    />
  );
}
