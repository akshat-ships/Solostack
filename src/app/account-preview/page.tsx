import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { DashboardShellProviders } from "@/components/layout/dashboard-shell-providers";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { MobileNav, MobileNavTrigger } from "@/components/layout/mobile-nav";
import type { BusinessProfile } from "@/features/onboarding/types";
import { ProductExplorer } from "@/features/products/explorer";
import { DataAndConsent } from "@/features/settings/components/data-and-consent";
import { SettingsNavDesktop, SettingsNavMobile } from "@/features/settings/components/settings-nav";
import { HelpAnswer, HelpHome } from "@/features/support/components/help-home";
import { SupportTicketForm } from "@/features/support/components/support-ticket-form";
import { findAnswer, helpTopics } from "@/features/support/help-content";
import type { SupportTicket } from "@/features/support/ticket-types";
import CompanyPage from "../(dashboard)/dashboard/settings/company/page";
import IvoPage from "../(dashboard)/dashboard/settings/ivo/page";

export const metadata = { title: "Account preview", robots: { index: false } };

const ticket = {
  id: "sample",
  subject: "Invoice shows the old logo",
  status: "waiting_on_customer",
  last_message_at: "2026-12-19T10:00:00Z",
} as SupportTicket;

const settings = (page: React.ReactNode) => (
  <div className="space-y-4">
    <SettingsNavMobile />
    <div className="flex items-start gap-5">
      <SettingsNavDesktop />
      <div className="min-w-0 flex-1 space-y-5">{page}</div>
    </div>
  </div>
);

// Fictional data, development only: /account-preview?p=help
const views: Record<string, () => React.ReactNode> = {
  help: () => <HelpHome tickets={[ticket]} form={<SupportTicketForm channel="in_app" />} />,
  answer: () => <HelpAnswer found={findAnswer(helpTopics[1].answers[4].slug)!} />,
  products: () => <ProductExplorer scope="preview" suggestion="invoices" />,
  data: () =>
    settings(<DataAndConsent consent={{ version: "2026-06-24", at: "2026-11-02T06:00:00Z" }} />),
  ivo: () => settings(<IvoPage />),
  company: () => settings(<CompanyPage />),
};

export default async function AccountPreview({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const view = views[(await searchParams).p ?? "help"];
  if (!view) notFound();
  const profile = {
    fullName: "Riya Sharma",
    businessName: "Riya Studio",
    email: "",
    persona: null,
  } as BusinessProfile;
  return (
    <DashboardShellProviders profile={profile} subscription={null} currentOrgId="sample">
      <div data-surface="workspace" className="flex min-h-dvh bg-background">
        <AppSidebar />
        <MobileNav />
        <main className="mx-auto min-w-0 max-w-[90rem] flex-1 px-4 pb-24 pt-2 md:px-8">
          <div className="flex min-h-14 items-center gap-3">
            <MobileNavTrigger />
            <span className="text-sm text-muted-foreground">Sample workspace</span>
          </div>
          {view()}
        </main>
        <MobileBottomNav />
      </div>
    </DashboardShellProviders>
  );
}
