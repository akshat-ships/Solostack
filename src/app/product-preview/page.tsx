import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { DashboardShellProviders } from "@/components/layout/dashboard-shell-providers";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { MobileNav, MobileNavTrigger } from "@/components/layout/mobile-nav";
import type { BusinessProfile } from "@/features/onboarding/types";
import { ProductFrame } from "@/features/products/product-frame";
import { InvoicesListView } from "@/features/invoices/components/invoices-list-view";
import { ContractsListView } from "@/features/contracts/components/contracts-list-view";
import { ProposalsListView } from "@/features/proposals/components/proposals-list-view";
import { TemplatesView } from "@/features/templates/components/templates-view";
import { BUILTIN_TEMPLATES } from "@/features/templates/builtin";
import { ClientsListView } from "@/features/clients/components/clients-list-view";
import { LeadFormsView } from "@/features/lead-forms/components/lead-forms-view";
import { QuestionnairesView } from "@/features/questionnaires/components/questionnaires-view";
import { WelcomeListView } from "@/features/welcome-documents/components/welcome-list-view";
import { MeetingsHubView } from "@/features/meetings/components/meetings-hub-view";
import { PortalIndexView } from "@/features/portals/components/portal-index-view";
import { ProjectsListView } from "@/features/projects/components/projects-list-view";
import { PROJECT_KANBAN_STATUSES } from "@/features/projects/status";
import { TimeDashboardView } from "@/features/time/components/time-dashboard-view";
import { DocumentStageBoard } from "@/features/documents/stage-board";
import { LateBoard } from "@/features/collections/late-board";
import { GstGauge } from "@/features/compliance/gst-gauge";
import { PageHeader } from "@/components/shared/page-header";
import { moneyByClient } from "@/features/clients/money";
import * as s from "./sample";

export const metadata = { title: "Product preview", robots: { index: false } };

// The samples hold only the fields each list reads, so they are cast once here.
/* eslint-disable @typescript-eslint/no-explicit-any */
const views: Record<string, (empty: boolean) => React.ReactNode> = {
  invoices: (e) => (
    <InvoicesListView
      invoices={e ? [] : (s.invoices as any)}
      clients={s.clients}
      projects={[]}
      nextInvoiceNumber="RS-039"
    />
  ),
  contracts: (e) => (
    <ContractsListView contracts={e ? [] : (s.contracts as any)} clients={s.names} projects={[]} />
  ),
  proposals: (e) => (
    <ProposalsListView proposals={e ? [] : (s.proposals as any)} clients={s.names} projects={[]} />
  ),
  documents: () => (
    <div className="space-y-6">
      <PageHeader title="Every document, in the order you’ll need it" />
      <DocumentStageBoard stages={s.stages} />
    </div>
  ),
  collections: () => (
    <div className="space-y-6">
      <PageHeader title="What’s late, and for how long" />
      <LateBoard invoices={s.late as any} today="2026-12-23" readOnly={false} />
    </div>
  ),
  compliance: () => (
    <div className="max-w-md">
      <GstGauge turnover={530000} limit={2000000} />
    </div>
  ),
  templates: (e) => (
    <TemplatesView templates={e ? [] : BUILTIN_TEMPLATES.slice(0, 4)} builtins={BUILTIN_TEMPLATES} />
  ),
  clients: (e) => (
    <ClientsListView
      clients={e ? [] : s.clients}
      money={moneyByClient(s.invoices as any, "2026-12-23")}
    />
  ),
  "lead-forms": (e) => (
    <LeadFormsView
      forms={e ? [] : (s.forms as any)}
      submissions={(e ? { ...s.submissions, items: [], total: 0 } : s.submissions) as any}
      submissionSearch=""
      totalCaptured={e ? 0 : 2}
      publicBaseUrl="https://example.com"
    />
  ),
  questionnaires: (e) => (
    <QuestionnairesView
      questionnaires={e ? [] : (s.questionnaires as any)}
      templates={[]}
      clients={s.names}
    />
  ),
  welcome: (e) => <WelcomeListView documents={e ? [] : (s.welcome as any)} clients={s.names} />,
  meetings: (e) => (
    <MeetingsHubView
      meetings={e ? [] : (s.meetings as any)}
      calendar={{
        configured: true,
        tokenStorageReady: true,
        connected: true,
        email: "riya@example.com",
      }}
    />
  ),
  portal: (e) => (
    <PortalIndexView ownedPortals={e ? [] : s.portals} clients={s.clients} activeClientIds={["c0"]} />
  ),
  projects: (e) => (
    <ProjectsListView
      projects={e ? [] : (s.projects(PROJECT_KANBAN_STATUSES) as any)}
      clients={s.names}
    />
  ),
  time: (e) => (
    <TimeDashboardView
      entries={e ? [] : (s.entries as any)}
      summaryEntries={e ? [] : (s.entries as any)}
      total={e ? 0 : 3}
      page={1}
      pageSize={50}
      filters={{ q: "", project: "all", status: "all", from: "", to: "" }}
      unbilled={e ? { seconds: 0, amount: 0 } : { seconds: 7800, amount: 4333 }}
      runningTimer={null}
      analytics={s.analytics as any}
      projects={s.projects(PROJECT_KANBAN_STATUSES)}
      clients={s.names}
      defaultHourlyRate={2000}
    />
  ),
};
/* eslint-enable @typescript-eslint/no-explicit-any */

export default async function ProductPreview({
  searchParams,
}: {
  searchParams: Promise<{ p?: string; empty?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { p = "invoices", empty } = await searchParams;
  const view = Object.hasOwn(views, p) ? views[p] : undefined;
  if (!view) notFound();
  const profile = { fullName: "Riya Sharma", businessName: "Riya Studio", persona: null };
  return (
    <DashboardShellProviders
      profile={profile as BusinessProfile}
      subscription={null}
      currentOrgId="sample"
    >
      <div data-surface="workspace" className="flex min-h-dvh bg-background">
        <AppSidebar />
        <MobileNav />
        <main className="mx-auto min-w-0 max-w-[90rem] flex-1 px-4 pb-24 pt-2 md:px-8">
          <div className="flex min-h-14 items-center justify-between">
            <MobileNavTrigger />
            <span className="text-sm text-muted-foreground">Sample workspace</span>
          </div>
          <ProductFrame at={"/dashboard/" + p}>{view(!!empty)}</ProductFrame>
        </main>
        <MobileBottomNav />
      </div>
    </DashboardShellProviders>
  );
}
