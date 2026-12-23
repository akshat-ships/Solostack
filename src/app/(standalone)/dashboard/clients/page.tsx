import { ClientsListView } from "@/features/clients/components/clients-list-view";
import { listClients } from "@/features/clients/server";

import { moneyByClient } from "@/features/clients/money";
import { listInvoices } from "@/features/invoices/server";

const LIMIT = 1000;

export const metadata = { title: "Clients" };
export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ create?: string }>;
}

export default async function ClientsPage({ searchParams }: Props) {
  const [clients, invoices, sp] = await Promise.all([
    listClients({ limit: 200 }),
    // Totals from a partial list would be wrong, so they are left out instead.
    listInvoices({ limit: LIMIT }).catch(() => undefined),
    searchParams,
  ]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const money = invoices && invoices.length < LIMIT ? moneyByClient(invoices, today) : undefined;
  return <ClientsListView clients={clients} money={money} autoCreate={sp.create === "1"} />;
}
