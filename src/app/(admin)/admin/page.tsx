/**
 * /admin - command center.
 *
 * A founder-facing operating room: top-level health, work queue,
 * integration status, and recent audit activity. Built on the shared admin
 * design-system kit (src/components/admin/kit.tsx) so it stays consistent with
 * the rest of the console. Data layer is unchanged - this is presentation only.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  CreditCard,
  Gauge,
  LifeBuoy,
  Mail,
  ShieldAlert,
  Users,
  Zap,
  Clock,
  Activity,
  TrendingUp,
  MessageSquare,
} from "lucide-react";
import { getRecentAlerts, getRecentAdminActivity } from "@/features/admin/queries";
import { getAdminNowData } from "@/features/admin/metrics-cache";
import { AdminPageHeader } from "@/components/admin/page-header";
import {
  AdminSection,
  KpiGrid,
  StatCard,
  Panel,
  MetricList,
  Badge,
  ToneDot,
  EmptyState,
  PanelLink,
  type Tone,
} from "@/components/admin/kit";
import { formatIstStamp, formatPaiseInr, formatRelative, shortenId } from "@/features/admin/format";
import { isBrevoConfigured } from "@/lib/brevo-api";
import { isRazorpayConfigured } from "@/lib/razorpay-api";
import { isSentryConfigured, getSentryStats24h, getSentryIssues } from "@/lib/sentry-api";
import { NowAutoRefresh } from "@/components/admin/now-auto-refresh";
import { getCronHealthSummary } from "@/features/admin/cron-queries";

export const dynamic = "force-dynamic";

export default async function AdminNowPage() {
  const [now, alerts, recent] = await Promise.all([
    getAdminNowData(),
    getRecentAlerts(5),
    getRecentAdminActivity(10),
  ]);
  const { revenue, pipeline, comms, support } = now;

  // Reliability signals: inline Sentry + support SLA breaches.
  const sentryConfigured = isSentryConfigured();
  const [sentryStats, sentryIssues] = sentryConfigured
    ? await Promise.all([getSentryStats24h(), getSentryIssues({ query: "is:unresolved", limit: 100 })])
    : [null, [] as Awaited<ReturnType<typeof getSentryIssues>>];
  const sentryEvents = sentryStats?.total ?? 0;
  const sentryUnresolved = sentryIssues.length;
  const sentryUnresolvedLabel = sentryUnresolved >= 100 ? "100+" : String(sentryUnresolved);
  const slaBreached = now.supportMetrics.slaBreached;
  const cronHealth = await getCronHealthSummary();
  const cronProblems = cronHealth.stale + cronHealth.failing;

  const emailFailureCount = comms.emailFailuresLast24h + comms.suppressionsAddedLast24h;
  const queueItems: QueueItem[] = [
    {
      href: "/admin/support",
      icon: LifeBuoy,
      title: "Support inbox",
      detail:
        support.total_open > 0
          ? `${support.total_open} open thread${support.total_open === 1 ? "" : "s"}`
          : "Inbox is clean",
      value: support.total_open,
      tone: support.total_open >= 10 ? "alert" : support.total_open > 0 ? "warn" : "ok",
    },
    {
      href: "/admin/security?severity=alert",
      icon: ShieldAlert,
      title: "Security alerts",
      detail:
        comms.securityAlertsLast24h > 0
          ? "Review high-severity events from the last 24h"
          : "No alert-level events",
      value: comms.securityAlertsLast24h,
      tone: comms.securityAlertsLast24h > 0 ? "alert" : "ok",
    },
    {
      href: "/admin/emails?status=failed",
      icon: Mail,
      title: "Email delivery",
      detail:
        emailFailureCount > 0
          ? `${comms.emailFailuresLast24h} failures, ${comms.suppressionsAddedLast24h} new suppressions`
          : "No delivery issues found",
      value: emailFailureCount,
      tone: comms.emailFailuresLast24h >= 5 ? "alert" : emailFailureCount > 0 ? "warn" : "ok",
    },
    {
      href: "/admin/subscriptions?status=past_due",
      icon: CreditCard,
      title: "Billing recovery",
      detail:
        revenue.pastDueLast7d > 0
          ? "Past-due subscriptions changed in the last 7d"
          : "No fresh past-due movement",
      value: revenue.pastDueLast7d,
      tone: revenue.pastDueLast7d > 0 ? "warn" : "ok",
    },
    {
      href: "/admin/subscriptions?status=trialing",
      icon: Zap,
      title: "Trials ending",
      detail:
        pipeline.trialingEndingSoon > 0
          ? "Trialing accounts ending within 3 days"
          : "No trials need attention",
      value: pipeline.trialingEndingSoon,
      tone: pipeline.trialingEndingSoon > 0 ? "warn" : "ok",
    },
    {
      href: "/admin/jobs",
      icon: Clock,
      title: "Scheduled jobs",
      detail: `${cronHealth.failing} failing, ${cronHealth.stale} not running on time`,
      value: cronProblems,
      tone: cronHealth.failing > 0 ? "alert" : "warn",
    },
    {
      href: "/admin/sentry",
      icon: Bug,
      title: "App errors",
      detail: "Errors nobody has marked as fixed",
      value: sentryUnresolved,
      tone: "warn",
    },
  ];

  const waiting = queueItems.filter((item) => item.value > 0);

  const integrations: IntegrationItem[] = [
    {
      label: "Razorpay",
      href: "/admin/razorpay",
      configured: isRazorpayConfigured(),
      description: "Live payments and subscription metrics",
    },
    {
      label: "Brevo",
      href: "/admin/emails",
      configured: isBrevoConfigured(),
      description: "Email stats, logs, and suppressions",
    },
    {
      label: "Sentry",
      href: "/admin/sentry",
      configured: isSentryConfigured(),
      description: "Error feed and unresolved issues",
    },
    {
      label: "Slack",
      href: "/admin/settings",
      configured: !!process.env.OPS_SLACK_WEBHOOK_URL?.trim(),
      description: "Ops alert webhook",
    },
  ];

  return (
    <AdminSection>
      <AdminPageHeader
        title={
          waiting.length === 0
            ? "Nothing needs you right now"
            : `${waiting.length} ${waiting.length === 1 ? "thing" : "things"} to look at`
        }
        subtitle={
          <span className="tabular-nums">
            {formatIstStamp(new Date().toISOString())} IST - operational view
          </span>
        }
        actions={
          <>
            <NowAutoRefresh computedAt={now.computedAt} cached={now.cached} />
            <HeaderLink href="/admin/users" icon={Users}>
              Users
            </HeaderLink>
            <HeaderLink href="/admin/support" icon={LifeBuoy}>
              Support
            </HeaderLink>
            <HeaderLink href="/admin/settings" icon={Gauge}>
              Settings
            </HeaderLink>
          </>
        }
      />

      <Panel
        title="Waiting for you"
        action={<PanelLink href="/admin/support">support</PanelLink>}
        bodyClassName="p-0"
      >
        {waiting.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="Nothing is waiting">
            No support, security, email, billing, job or error items are flagged.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {waiting.map((item) => (
              <QueueRow key={item.title} item={item} />
            ))}
          </ul>
        )}
      </Panel>

      {/* Reliability KPIs */}
      <KpiGrid cols={sentryConfigured ? 5 : 3}>
        {sentryConfigured ? (
          <>
            <StatCard
              href="/admin/sentry"
              icon={Bug}
              label="Errors 24h"
              value={sentryEvents}
              tone={sentryEvents > 0 ? "warn" : "ok"}
            />
            <StatCard
              href="/admin/sentry"
              icon={AlertTriangle}
              label="Unresolved"
              value={sentryUnresolvedLabel}
              tone={sentryUnresolved > 0 ? "warn" : "ok"}
            />
          </>
        ) : null}
        <StatCard
          href="/admin/support?tab=needs_reply"
          icon={Clock}
          label="SLA breached"
          value={slaBreached}
          tone={slaBreached > 0 ? "alert" : "ok"}
        />
        <StatCard
          href="/admin/support?tab=needs_reply"
          icon={LifeBuoy}
          label="Needs reply"
          value={now.supportMetrics.needsReply}
          tone={now.supportMetrics.needsReply > 0 ? "warn" : "ok"}
        />
        <StatCard
          href="/admin/jobs"
          icon={Clock}
          label="Jobs at risk"
          value={cronProblems}
          tone={cronHealth.failing > 0 ? "alert" : cronProblems > 0 ? "warn" : "ok"}
        />
      </KpiGrid>

      {/* Work queue + operating metrics, with sidebar */}
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Panel
            title="Today in numbers"
            icon={TrendingUp}
            subtitle="Revenue, pipeline, support, and communications."
            bodyClassName="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <MetricList
              title="Revenue"
              icon={CreditCard}
              items={[
                ["Captured today", formatPaiseInr(revenue.capturedTodayPaise)],
                ["Captured week", formatPaiseInr(revenue.capturedWeekPaise)],
                ["Active subs", revenue.activeSubscriptions.toLocaleString("en-IN")],
                ["Past due 7d", revenue.pastDueLast7d.toLocaleString("en-IN")],
              ]}
            />
            <MetricList
              title="Pipeline"
              icon={Zap}
              items={[
                ["Signups 24h", pipeline.signupsLast24h.toLocaleString("en-IN")],
                ["Signups 7d", pipeline.signupsLast7d.toLocaleString("en-IN")],
                ["Unverified >7d", pipeline.unverifiedOlderThan7d.toLocaleString("en-IN")],
                ["Trials <=3d", pipeline.trialingEndingSoon.toLocaleString("en-IN")],
              ]}
            />
            <MetricList
              title="Support"
              icon={LifeBuoy}
              items={[
                ["Open chats 24h", support.open_chats_24h.toLocaleString("en-IN")],
                ["Open tickets", support.open_tickets.toLocaleString("en-IN")],
                ["Total open", support.total_open.toLocaleString("en-IN")],
                ["Resolved 7d", support.resolved_7d.toLocaleString("en-IN")],
              ]}
            />
            <MetricList
              title="Comms"
              icon={Mail}
              items={[
                ["Email failures", comms.emailFailuresLast24h.toLocaleString("en-IN")],
                ["Suppressions", comms.suppressionsAddedLast24h.toLocaleString("en-IN")],
                ["Security alerts", comms.securityAlertsLast24h.toLocaleString("en-IN")],
                ["Security events", comms.securityEventsLast24h.toLocaleString("en-IN")],
              ]}
            />
          </Panel>

          <Panel
            title="Security alerts"
            icon={AlertTriangle}
            tone={alerts.length > 0 ? "alert" : "neutral"}
            subtitle="Recent alert-level security events."
            action={<PanelLink href="/admin/security?severity=alert">security</PanelLink>}
          >
            {alerts.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="All clear">
                No alert-level security events in the last 24h.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-border/50 overflow-hidden rounded-lg border bg-background/50">
                {alerts.map((alert) => (
                  <li key={alert.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{alert.kind}</div>
                      <div className="mt-0.5 text-micro text-muted-foreground">
                        {alert.request_id ? `req ${shortenId(alert.request_id)} - ` : null}
                        {alert.user_id ? `user ${shortenId(alert.user_id)} - ` : null}
                        {formatRelative(alert.created_at)}
                      </div>
                    </div>
                    <AlertTriangle className="h-4 w-4 shrink-0 text-destructive-strong" />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <aside className="space-y-4">
          <Panel
            title="System"
            icon={Activity}
            action={<PanelLink href="/admin/settings">configure</PanelLink>}
            bodyClassName="space-y-2.5"
          >
            {integrations.map((item) => (
              <IntegrationRow key={item.label} item={item} />
            ))}
          </Panel>

          <Panel
            title="Last admin actions"
            icon={MessageSquare}
            subtitle="Last 10 audited operations."
            action={<PanelLink href="/admin/audit">audit</PanelLink>}
          >
            {recent.length === 0 ? (
              <EmptyState icon={Gauge}>No writes have been audited yet.</EmptyState>
            ) : (
              <ul className="space-y-2">
                {recent.map((row) => (
                  <li key={row.id} className="rounded-lg border bg-background/50 p-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <ToneDot tone={row.success ? "ok" : "alert"} />
                      <span className="min-w-0 flex-1 truncate font-medium">{row.kind}</span>
                      <span className="font-mono text-micro text-muted-foreground">
                        {row.duration_ms}ms
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {row.target_type}
                      {row.target_id ? ` - ${shortenId(row.target_id)}` : ""}
                      {" - "}
                      {formatRelative(row.created_at)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </section>
    </AdminSection>
  );
}

interface QueueItem {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  detail: string;
  value: number;
  tone: Tone;
}

interface IntegrationItem {
  label: string;
  href: string;
  configured: boolean;
  description: string;
}

function HeaderLink({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </Link>
  );
}

function QueueRow({ item }: { item: QueueItem }) {
  const Icon = item.icon;
  return (
    <li>
      <Link
        href={item.href}
        className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted"
      >
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{item.title}</span>
          <span className="block text-muted-foreground">{item.detail}</span>
        </span>
        <Badge tone={item.tone}>{item.value.toLocaleString("en-IN")}</Badge>
        <span className="hidden text-sm font-semibold text-primary sm:block">Review</span>
      </Link>
    </li>
  );
}

function IntegrationRow({ item }: { item: IntegrationItem }) {
  return (
    <Link
      href={item.href}
      className="flex items-center justify-between gap-3 rounded-lg border bg-background/50 px-3 py-2.5 text-xs transition-colors hover:bg-accent/50"
    >
      <span className="min-w-0">
        <span className="block font-medium">{item.label}</span>
        <span className="block truncate text-micro text-muted-foreground">{item.description}</span>
      </span>
      <Badge tone={item.configured ? "ok" : "warn"}>{item.configured ? "live" : "setup"}</Badge>
    </Link>
  );
}
