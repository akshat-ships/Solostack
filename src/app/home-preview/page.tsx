import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CreateMenu } from "@/components/layout/create-menu";
import { DashboardShellProviders } from "@/components/layout/dashboard-shell-providers";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { MobileNav, MobileNavTrigger } from "@/components/layout/mobile-nav";
import { replay } from "@/features/deals/model";
import { workQueue } from "@/features/deals/recovery";
import { homeCases } from "@/features/home/cases";
import { DailyHome, FirstDayHome, HomeHeader, greeting } from "@/features/home/home";
import type { BusinessProfile } from "@/features/onboarding/types";
import type { MoneyBrief } from "@/features/ai-workflows/money-brief";
import { initial, on } from "../deal-preview/sample";
import { products, type Slug } from "@/features/products/catalog";
import { ProductExplorer } from "@/features/products/explorer";
import { SampleMenu } from "./menu";

export const metadata = { title: "Home preview", robots: { index: false } };

// Fictional data, development only. `?first=1` shows the first day, `?clear=1` a quiet one,
// `?add=1` the product list. `?menu=invoices,clients` picks what's in the menu.
export default async function HomePreview({
  searchParams,
}: {
  searchParams: Promise<{ first?: string; clear?: string; add?: string; menu?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { first, clear, add, menu } = await searchParams;
  const picked = (menu ?? "collectant").split(",");
  const ids: Slug[] = products.filter((p) => picked.includes(p.slug)).map((p) => p.slug);
  const profile = {
    userId: "sample-user",
    fullName: "Riya Sharma",
    businessName: "Riya Studio",
    email: "",
    persona: null,
  } as BusinessProfile;
  const brief: MoneyBrief = {
    today: on,
    headline: "",
    stats: { outstanding: clear ? 0 : 42000, overdue: clear ? 0 : 18000, likelyThisWeek: 0, stuck: 0 },
    items: clear
      ? []
      : [
          {
            id: "sample",
            kind: "due_today",
            priority: 1,
            title: "Mint & Co",
            detail: "Invoice INV-0042 is due today.",
            amount: { value: 24000, currency: "INR" },
            primary: { type: "open", label: "Open invoice", href: "/dashboard/invoices" },
            secondary: null,
          },
        ],
    allClear: !!clear,
  };
  const cases = homeCases(clear ? [] : workQueue(initial.map(replay), on), on);
  return (
    // The real menus without the signed-in parts of the top bar, which need an account.
    <DashboardShellProviders profile={profile} subscription={null} currentOrgId="sample">
      <SampleMenu ids={ids}>
        <div data-surface="workspace" className="flex min-h-dvh bg-background">
          <AppSidebar />
          <MobileNav />
          <main className="mx-auto min-w-0 max-w-[90rem] flex-1 px-4 pb-24 pt-2 md:px-8">
            <div className="flex min-h-14 items-center justify-between">
              <MobileNavTrigger />
              <span className="text-sm text-muted-foreground">Sample workspace</span>
              <CreateMenu />
            </div>
            <div className="space-y-6">
              {add ? (
                <ProductExplorer scope="sample-user:sample" />
              ) : first ? (
                <>
                  <HomeHeader
                    title="Welcome, Riya"
                    line="Your workspace is ready. It’s empty, and that’s fine."
                  />
                  <FirstDayHome name="Riya" paymentReady={false} chosen={ids} />
                </>
              ) : (
                <>
                  <HomeHeader {...greeting("Riya")} />
                  <DailyHome cases={cases} brief={brief} readOnly={false} persona={null} />
                </>
              )}
            </div>
          </main>
          <MobileBottomNav />
        </div>
      </SampleMenu>
    </DashboardShellProviders>
  );
}
