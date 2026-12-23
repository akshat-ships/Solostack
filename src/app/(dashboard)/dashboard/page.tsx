import { Suspense } from "react";
import Link from "next/link";
import { FileText, FolderKanban, UserPlus } from "lucide-react";

import { ActivityTimeline } from "@/components/dashboard/activity-timeline";
import { BusinessCommandCenterLazy } from "@/components/dashboard/business-command-center-lazy";
import { ReferralNudge } from "@/features/referral/components/referral-card";
import { RecentClients } from "@/components/dashboard/recent-clients";
import { RecentInvoices } from "@/components/dashboard/recent-invoices";
import { UpcomingReminders } from "@/components/dashboard/upcoming-reminders";
import { AutomationSuggestions } from "@/components/dashboard/automation-suggestions";
import { IvoPreparedActions } from "@/components/dashboard/ivo-prepared-actions";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileCompletenessAlert } from "@/features/onboarding/components/profile-completeness-alert";
import { PaymentStart } from "@/components/dashboard/payment-start";
import { FirstPaymentChecklist } from "@/components/dashboard/first-payment-checklist";
import {
  getKpiSnapshot,
  getRecentFeedSnapshot,
  getRecentClientsSnapshot,
  getRemindersSnapshot,
  getActivationState,
} from "@/features/dashboard/server";
import { getBusinessProfile } from "@/features/onboarding/server";
import { getCurrentSubscription } from "@/features/subscription/server";
import { FreePlanBanner } from "@/components/dashboard/free-plan-banner";
import { EARLY_ACCESS_MODE } from "@/config/product-mode";
import { getAutomationLiteSnapshot } from "@/features/automation/server";
import { getMoneyBriefAction } from "@/features/ai-workflows/money-brief-actions";
import { MoneyBriefCard } from "@/features/ai-workflows/components/money-brief-card";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";


function firstNameOf(
  profile: { fullName: string; displayName?: string | null } | null,
): string {
  const source = profile?.displayName ?? profile?.fullName;
  if (!source) return "back";
  return source.trim().split(/\s+/)[0] ?? "back";
}

// ─── Async streaming sections ────────────────────────────────────────────────

async function KpiSection() {
  const {
    collectedAllTime,
    outstanding,
    overdueAmount,
    activeProjects,
    weeklyBillableSeconds,
    weeklyBillableAmount,
    revenueSeries,
  } = await getKpiSnapshot();
  return (
    <BusinessCommandCenterLazy
      collectedAllTime={collectedAllTime}
      outstanding={outstanding}
      overdueAmount={overdueAmount}
      activeProjects={activeProjects}
      weeklyBillableSeconds={weeklyBillableSeconds}
      weeklyBillableAmount={weeklyBillableAmount}
      revenueSeries={revenueSeries}
    />
  );
}

// Track 4.3: what needs the user today — cash, chasing, approvals, deadlines.
async function MoneyBriefSection() {
  const res = await getMoneyBriefAction();
  if (!res.ok) return null;
  const { readOnly, ...brief } = res.data;
  return <MoneyBriefCard brief={brief} readOnly={readOnly} />;
}

async function FeedSection() {
  const { recentInvoices, activity } = await getRecentFeedSnapshot();
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <RecentInvoices items={recentInvoices} />
      </div>
      <ActivityTimeline items={activity} />
    </div>
  );
}

async function AutomationSection() {
  const { suggestions: all } = await getAutomationLiteSnapshot();
  // Overdue follow-ups already lead the money brief — don't repeat them.
  const suggestions = all.filter((s) => s.triggerKey !== "invoice_overdue_followup");
  return (
    <div className="space-y-4">
      {/* Artifacts Ivo already drafted, awaiting one-click approval. */}
      <IvoPreparedActions />
      {suggestions.length > 0 ? <AutomationSuggestions suggestions={suggestions} /> : null}
    </div>
  );
}

// Quick actions was removed: every shortcut in it (new invoice, add client,
// log time, send reminder) is already in the header, sidebar, mobile "+"
// and ⌘K. Its referral nudge keeps a spot here.
async function BottomGridSection({ referralCode }: { referralCode: string | null }) {
  const [{ recentClients }, { reminders }] = await Promise.all([
    getRecentClientsSnapshot(),
    getRemindersSnapshot(),
  ]);
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <RecentClients items={recentClients} />
      <div className="space-y-4">
        <UpcomingReminders items={reminders} />
        {referralCode ? <ReferralNudge code={referralCode} /> : null}
      </div>
    </div>
  );
}

// ─── Skeleton fallbacks ───────────────────────────────────────────────────────

function KpiSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.38fr)]">
        <div className="space-y-5 border-b p-5 sm:p-6 lg:border-b-0 lg:border-r">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-3">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-9 w-32" />
              <Skeleton className="h-4 w-48" />
            </div>
            <Skeleton className="h-7 w-36 rounded-full" />
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-lg border p-3">
                <Skeleton className="mb-3 h-3 w-20" />
                <Skeleton className="h-6 w-24" />
              </div>
            ))}
          </div>
          <Skeleton className="h-16 w-full rounded-lg" />
        </div>
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-52" />
            </div>
            <Skeleton className="h-7 w-36 rounded-full" />
          </div>
          <Skeleton className="h-[260px] w-full rounded-lg sm:h-[310px]" />
        </div>
      </div>
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="rounded-lg border bg-card p-5">
        <Skeleton className="mb-4 h-4 w-32" />
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-2.5 w-20" />
              </div>
              <Skeleton className="h-3 w-16" />
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-lg border bg-card p-5">
        <Skeleton className="mb-4 h-4 w-24" />
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="mt-0.5 h-6 w-6 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-2.5 w-20" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AutomationSkeleton() {
  return (
    <div className="rounded-lg border bg-card p-5">
      <Skeleton className="mb-2 h-4 w-44" />
      <Skeleton className="mb-5 h-3 w-72 max-w-full" />
      <div className="grid gap-3 lg:grid-cols-2">
        <Skeleton className="h-20 rounded-lg" />
        <Skeleton className="h-20 rounded-lg" />
      </div>
    </div>
  );
}

function BottomGridSkeleton() {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="rounded-lg border bg-card p-5">
          <Skeleton className="mb-4 h-4 w-28" />
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, j) => (
              <div key={j} className="flex items-center gap-3">
                <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                <Skeleton className="h-3 w-28" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function DashboardPage() {
  const [profile, sub, activation] = await Promise.all([
    getBusinessProfile(),
    getCurrentSubscription(),
    getActivationState(),
  ]);
  const greetingName = firstNameOf(profile);
  const setup = !activation.activated && (
    <div className="space-y-4">
      <FirstPaymentChecklist state={activation} persona={profile?.persona ?? null} />
      {profile && <ProfileCompletenessAlert profile={profile} />}
    </div>
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        title={activation.activated || activation.hasInvoice ? `Welcome back, ${greetingName}` : `Welcome, ${greetingName}`}
        description={
          activation.activated
            ? "Your money, work, and next moves in one clear view."
            : "Track outstanding payments or bill a client for new work."
        }
        className="border-b-0 pb-0 sm:pb-0"
        actions={
          <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">
            <Button asChild size="sm" variant="ghost" className="px-2 sm:px-3">
              <Link href="/dashboard/clients?create=1">
                <UserPlus /> <span className="sm:hidden">Client</span><span className="hidden sm:inline">New client</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost" className="px-2 sm:px-3">
              <Link href="/dashboard/projects?create=1">
                <FolderKanban /> <span className="sm:hidden">Project</span><span className="hidden sm:inline">New project</span>
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="rounded-lg px-2 sm:px-3"
            >
              <Link href="/dashboard/invoices/new">
                <FileText /> <span className="sm:hidden">Invoice</span><span className="hidden sm:inline">New invoice</span>
              </Link>
            </Button>
          </div>
        }
      />

      {!activation.activated ? (
        <>
          {activation.hasInvoice ? setup : (
            <>
              <PaymentStart />
              <details className="rounded-lg border bg-card px-5 pb-0 open:pb-5">
                <summary className="cursor-pointer py-4 font-medium">Set up invoicing</summary>
                {setup}
              </details>
            </>
          )}
          {activation.hasInvoice ? (
            <Suspense fallback={<FeedSkeleton />}>
              <FeedSection />
            </Suspense>
          ) : null}
        </>
      ) : (
        <>
          {/* What needs you first: the brief, then what Ivo already drafted. */}
          <Suspense fallback={<Skeleton className="h-40 w-full rounded-lg" />}>
            <MoneyBriefSection />
          </Suspense>

          <Suspense fallback={<AutomationSkeleton />}>
            <AutomationSection />
          </Suspense>

          {profile ? <ProfileCompletenessAlert profile={profile} /> : null}

          {/* How the business is doing */}
          <Suspense fallback={<KpiSkeleton />}>
            <KpiSection />
          </Suspense>

          {!EARLY_ACCESS_MODE && (!sub || sub.plan === "free") ? (
            <FreePlanBanner clientsUsed={profile?.lifetimeClientsCreated ?? 0} />
          ) : null}

          <Suspense fallback={<FeedSkeleton />}>
            <FeedSection />
          </Suspense>

          <Suspense fallback={<BottomGridSkeleton />}>
            <BottomGridSection referralCode={profile?.referralCode ?? null} />
          </Suspense>
        </>
      )}
    </div>
  );
}
