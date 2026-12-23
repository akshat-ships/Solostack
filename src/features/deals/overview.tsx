import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCheck,
  ChevronRight,
  CircleCheck,
  Clock3,
  Inbox,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "./model";
import { shortDate } from "./form";
import { percent } from "./outcomes";
import { navigateDeal as go } from "./use-deal-navigation";
import { overviewData, type QueueRows } from "./overview-data";

const card = "min-w-0 rounded-lg border bg-card shadow-sm";
const cap = "flex min-h-16 items-center justify-between gap-2 px-4 sm:px-6";
const title = "font-display text-lg font-semibold tracking-tight";
const accents = [
  "bg-info-subtle text-info-strong",
  "bg-warning-subtle text-warning-strong",
  "bg-success-subtle text-success-strong",
  "bg-muted text-foreground",
];

function Attention({ rows }: { rows: QueueRows }) {
  return (
    <section className={card}>
      <div className={cap}>
        <h2 className="font-display text-base font-semibold tracking-tight sm:text-lg">
          Needs attention{" "}
          <span className="ml-1 inline-block rounded-sm bg-info-subtle px-2 py-1 align-middle font-sans text-xs text-info-strong">
            {rows.length}
          </span>
        </h2>
        <Button className="px-0 text-info-strong" size="lg" variant="ghost" onClick={() => go("today")}>
          View all <ArrowRight />
        </Button>
      </div>
      {!rows.length && (
        <div className="grid justify-items-center gap-2 border-t px-6 py-14 text-center">
          <CheckCheck className="size-7 text-success-strong" />
          <p className="font-semibold">Reviews are up to date</p>
          <p className="text-sm text-muted-foreground">New payment checks will appear here.</p>
        </div>
      )}
      {rows.slice(0, 5).map(({ d, open, overdue, title: action }) => {
        const c = d.recovery!;
        const flag = c.pendingClaim
          ? "Transfer reported"
          : c.refusal
            ? "Refused"
            : c.policy.disputed
              ? "Disputed"
              : "";
        const tone = c.pendingClaim ? 0 : flag ? 1 : 3;
        return (
          <button
            key={d.id}
            onClick={() => go(d.id)}
            className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-t px-4 py-5 text-left transition-colors last:rounded-b-lg hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6"
          >
            <span
              className={
                "grid size-10 place-items-center rounded-lg text-sm font-semibold " +
                accents[d.payer.length % 4]
              }
            >
              {d.payer
                .split(/\s+/)
                .map((word) => word[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </span>
            <span>
              <span className="block font-semibold">{d.payer}</span>
              <span className="block text-sm text-muted-foreground">{d.name}</span>
            </span>
            <span className="text-right">
              <span className="block font-mono font-medium">{money(open)}</span>
              <span
                className={
                  "text-xs font-medium " +
                  (overdue > 0 ? "text-warning-strong" : "text-muted-foreground")
                }
              >
                {overdue > 0
                  ? overdue + (overdue === 1 ? " day overdue" : " days overdue")
                  : c.intake.dueDate
                    ? "Due " + shortDate(c.intake.dueDate)
                    : "Date unconfirmed"}
              </span>
            </span>
            <span className="col-span-3 flex flex-wrap items-center gap-2 text-sm sm:col-span-2 sm:col-start-2">
              {flag && (
                <span className={"rounded-sm px-2 py-1 text-xs font-medium " + accents[tone]}>
                  {flag}
                </span>
              )}
              <span className="min-w-0 flex-1 font-medium text-info-strong">{action}</span>
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        );
      })}
    </section>
  );
}

function Progress({ data }: { data: ReturnType<typeof overviewData> }) {
  const { received, total, deductions } = data;
  const base = received + total + deductions;
  const segments = [
    { label: "Received", value: received, stroke: "text-success", dot: "bg-success", start: 0 },
    { label: "Outstanding", value: total, stroke: "text-primary", dot: "bg-primary", start: received },
    ...(deductions
      ? [
          {
            label: "Deductions",
            value: deductions,
            stroke: "text-warning",
            dot: "bg-warning",
            start: received + total,
          },
        ]
      : []),
  ];
  return (
    <section className={card}>
      <div className={cap}>
        <h2 className={title}>Payment progress</h2>
        <Button
          size="lg"
          variant="ghost"
          className="w-11 p-0"
          aria-label="View recovery outcomes"
          onClick={() => go("outcomes")}
        >
          <ArrowUpRight />
        </Button>
      </div>
      <div className="grid gap-5 px-5 pb-5 sm:grid-cols-2 sm:items-center lg:grid-cols-1">
        <div className="relative mx-auto grid size-44 place-items-center">
          <svg
            viewBox="0 0 120 120"
            aria-hidden
            className="absolute inset-0 size-full -rotate-90"
            fill="none"
            strokeWidth="10"
          >
            <circle cx="60" cy="60" r="53" className="text-muted" stroke="currentColor" />
            {base > 0 &&
              segments.map((s) => {
                const length = (s.value / base) * 100;
                const gap = length === 100 ? 0 : Math.min(0.65, length / 5);
                return (
                  <circle
                    key={s.label}
                    cx="60"
                    cy="60"
                    r="53"
                    pathLength="100"
                    stroke="currentColor"
                    className={s.stroke}
                    strokeDasharray={String(length - gap) + " " + String(100 - length + gap)}
                    strokeDashoffset={-((s.start / base) * 100 + gap / 2)}
                  />
                );
              })}
          </svg>
          <div className="text-center">
            <p className="font-display text-2xl font-semibold tracking-tight">
              {percent(received, base)}
            </p>
            <span className="text-sm text-muted-foreground">Received</span>
          </div>
        </div>
        <dl className="space-y-2">
          {segments.map((s) => (
            <div key={s.label} className="flex flex-wrap items-center justify-between gap-1 text-sm">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <span className={"size-2.5 rounded-full " + s.dot} />
                {s.label}
              </dt>
              <dd className="font-mono font-medium">{money(s.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function RecoveryOverview({ rows }: { rows: QueueRows }) {
  const data = overviewData(rows);
  const { today, upcoming, total, received, open, settled, pastDue, overdue, tracked } = data;
  const metrics = [
    {
      icon: Wallet,
      label: "Outstanding",
      value: money(total),
      hint: open.length + (open.length === 1 ? " open case" : " open cases"),
      color: "text-info-strong",
    },
    {
      icon: Clock3,
      label: "Overdue",
      value: money(pastDue),
      hint: overdue.length + (overdue.length === 1 ? " case past due" : " cases past due"),
      color: "text-warning-strong",
    },
    {
      icon: CircleCheck,
      label: "Received",
      value: money(received),
      hint: settled + (settled === 1 ? " case settled" : " cases settled"),
      color: "text-success-strong",
    },
    {
      icon: Inbox,
      label: "Review today",
      value: today.length,
      hint: upcoming.length + " scheduled later",
      color: "text-info-strong",
    },
  ];
  if (!tracked.length)
    return (
      <section className={card + " grid justify-items-center gap-4 px-6 py-14 text-center"}>
        <Wallet className="size-8 text-primary" />
        <h2 className={title}>Start with one unpaid project</h2>
        <p className="max-w-md text-muted-foreground">
          A client chat or an agency email can be your starting point. You can add a due date later.
        </p>
        <Button size="lg" onClick={() => go("new")}>
          Track your first payment <ArrowRight />
        </Button>
      </section>
    );
  return (
    <>
      <dl className={card + " grid grid-cols-2 lg:grid-cols-4"}>
        {metrics.map(({ icon: Icon, label, value, hint, color }, i) => (
          <div
            key={label}
            className={
              "min-w-0 p-4 sm:p-6 " +
              (i % 2 ? "border-l " : "") +
              (i > 1 ? "border-t lg:border-l lg:border-t-0 " : "")
            }
          >
            <dt className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Icon className={"size-4 shrink-0 " + color} />
              {label}
            </dt>
            <dd
              className={
                "my-2 font-mono text-xl font-medium tracking-tight sm:text-2xl xl:text-3xl " +
                (i === 2 ? color : "")
              }
            >
              {value}
            </dd>
            <dd className="text-sm text-muted-foreground">{hint}</dd>
          </div>
        ))}
      </dl>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(18rem,1fr)]">
        <Attention rows={today} />
        <div className="grid min-w-0 gap-5">
          <Progress data={data} />
          <section className={card}>
            <div className={cap}>
              <h2 className={title}>Upcoming reviews</h2>
              <CalendarClock className="size-5 text-muted-foreground" />
            </div>
            {!upcoming.length && (
              <p className="px-6 pb-5 text-sm text-muted-foreground">No reviews scheduled.</p>
            )}
            {upcoming.slice(0, 3).map(({ d, review, open }) => (
              <button
                key={d.id}
                onClick={() => go(d.id)}
                className="flex w-full items-center gap-3 border-t px-5 py-4 text-left hover:bg-accent/40"
              >
                <span className="min-w-12 rounded-lg bg-info-subtle py-1 text-center text-info-strong">
                  <span className="block text-xs font-medium uppercase">
                    {shortDate(review!).split(" ")[1]}
                  </span>
                  <span className="block font-display text-lg font-semibold">
                    {Number(review!.slice(-2))}
                  </span>
                </span>
                <span className="flex-1">
                  <span className="block font-semibold">{d.payer}</span>
                  <span className="text-sm text-muted-foreground">{money(open)} remaining</span>
                </span>
                <ChevronRight className="size-4" />
              </button>
            ))}
            {upcoming.length > 0 && (
              <Button
                size="lg"
                variant="ghost"
                className="w-full border-t text-info-strong"
                onClick={() => go("waiting")}
              >
                Open schedule <ArrowRight />
              </Button>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
