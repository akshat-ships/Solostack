import { Suspense } from "react";

import { ActivityTimeline } from "@/components/dashboard/activity-timeline";
import { BusinessCommandCenterLazy } from "@/components/dashboard/business-command-center-lazy";
import { ReferralNudge } from "@/features/referral/components/referral-card";
import { RecentClients } from "@/components/dashboard/recent-clients";
import { RecentInvoices } from "@/components/dashboard/recent-invoices";
import { UpcomingReminders } from "@/components/dashboard/upcoming-reminders";
import { AutomationSuggestions } from "@/components/dashboard/automation-suggestions";
import { IvoPreparedActions } from "@/components/dashboard/ivo-prepared-actions";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileCompletenessAlert } from "@/features/onboarding/components/profile-completeness-alert";
import { FirstPaymentChecklist } from "@/components/dashboard/first-payment-checklist";
import {
  getKpiSnapshot,
  getRecentFeedSnapshot,
  getRecentClientsSnapshot,
  getRemindersSnapshot,
  getActivationState,
} from "@/features/dashboard/server";
import { getBusinessProfile, requireHome } from "@/features/onboarding/server";
import { OnboardingTour } from "@/features/onboarding/components/onboarding-tour";
import { getCurrentSubscription } from "@/features/subscription/server";
import { FreePlanBanner } from "@/components/dashboard/free-plan-banner";
import { EARLY_ACCESS_MODE } from "@/config/product-mode";
import { getAutomationLiteSnapshot } from "@/features/automation/server";
import { DailyHome, FirstDayHome, HomeHeader, greeting } from "@/features/home/home";
import { getHomeCases } from "@/features/home/server";
import type { HomeCases } from "@/features/home/cases";
import type { Persona } from "@/features/onboarding/types";
import { getMoneyBriefAction } from "@/features/ai-workflows/money-brief-actions";

export const metadata = { title: "Home" };
export const dynamic = "force-dynamic";


function firstNameOf(
  profile: { fullName: string; displayName?: string | null } | null,
): string {
  const source = profile?.displayName ?? profile?.fullName;
  if (!source) return "there";
  return source.trim().split(/\s+/)[0] ?? "there";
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

// What needs the user today: cash, chasing, offers, approvals and deadlines.
async function DailySection({ cases, persona }: { cases: HomeCases | null; persona: Persona | null }) {
  const res = await getMoneyBriefAction().catch(() => null);
  const brief = res?.ok ? res.data : null;
  return <DailyHome cases={cases} brief={brief} readOnly={brief?.readOnly ?? true} persona={persona} />;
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
    <div className="overflow-hidden rounded-2xl border bg-card">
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
      <div className="rounded-2xl border bg-card p-5">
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
      <div className="rounded-2xl border bg-card p-5">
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
    <div className="rounded-2xl border bg-card p-5">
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
        <div key={i} className="rounded-2xl border bg-card p-5">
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
  const chosen = await requireHome();
  const [profile, sub, activation, cases] = await Promise.all([
    getBusinessProfile(),
    getCurrentSubscription(),
    getActivationState(),
    getHomeCases(),
  ]);
  const name = firstNameOf(profile);
  const persona = profile?.persona ?? null;
  const daily = activation.activated || !!cases?.tracked || !!cases?.offers.length || !!cases?.revisions.length;
  // Invoicing keeps its own checklist until the first invoice goes out.
  const setup = !activation.activated && (
    <div className="space-y-4">
      <FirstPaymentChecklist state={activation} persona={persona} />
      {profile && <ProfileCompletenessAlert profile={profile} />}
    </div>
  );
  const bills = !chosen || chosen.includes("invoices") || activation.hasInvoice;
  const invoicing =
    setup &&
    bills &&
    (activation.hasInvoice ? (
      setup
    ) : (
      <details className="rounded-2xl border bg-card px-5 pb-0 open:pb-5">
        <summary className="cursor-pointer py-4 font-medium">Set up invoicing</summary>
        {setup}
      </details>
    ));

  if (!daily)
    return (
      <div className="space-y-6">
        <HomeHeader
          title={`Welcome, ${name}`}
          line={
            activation.hasInvoice
              ? "Your first invoice is saved. Send it when you’re ready."
              : "Your workspace is ready. It’s empty, and that’s fine."
          }
        />
        {activation.hasInvoice && invoicing}
        <FirstDayHome name={name} paymentReady={activation.paymentReady} chosen={chosen ?? []} />
        <OnboardingTour done={profile?.tourCompleted} />
        {!activation.hasInvoice && invoicing}
        {activation.hasInvoice && (
          <Suspense fallback={<FeedSkeleton />}>
            <FeedSection />
          </Suspense>
        )}
      </div>
    );

  return (
    <div className="space-y-6">
      <HomeHeader {...greeting(name)} />
      <OnboardingTour done={profile?.tourCompleted} />
      <Suspense fallback={<Skeleton className="h-80 w-full rounded-2xl" />}>
        <DailySection cases={cases} persona={persona} />
      </Suspense>
      {invoicing}

      <Suspense fallback={<AutomationSkeleton />}>
        <AutomationSection />
      </Suspense>

      {activation.activated && (
        <>
          {profile ? <ProfileCompletenessAlert profile={profile} /> : null}

          {/* How the business is doing */}
          <Suspense fallback={<KpiSkeleton />}>
            <KpiSection />
          </Suspense>

          {!EARLY_ACCESS_MODE && (!sub || sub.plan === "free") ? (
            <FreePlanBanner clientsUsed={profile?.lifetimeClientsCreated ?? 0} />
          ) : null}
        </>
      )}

      {(activation.activated || activation.hasInvoice) && (
        <Suspense fallback={<FeedSkeleton />}>
          <FeedSection />
        </Suspense>
      )}

      <Suspense fallback={<BottomGridSkeleton />}>
        <BottomGridSection referralCode={profile?.referralCode ?? null} />
      </Suspense>
    </div>
  );
}
