import type { Ref } from "react";
import { ArrowRight, CalendarClock, ChevronRight } from "lucide-react";
import { Count } from "@/components/shared/count";
import { Button } from "@/components/ui/button";
import { AgentPanel } from "./agent-panel";
import { collectantWork } from "./agent-work";
import { cashReceived } from "../collections/collectant-workflow";
import { money } from "./model";
import { shortDate } from "./dates";
import { overviewData, type QueueRows } from "./overview-data";
import type { Plans } from "./plan-store";
import { caseBoard, type CaseBoard } from "./story";
import { navigateDeal as go } from "./use-deal-navigation";

type Case = CaseBoard["cases"][number];
type TitleRef = Ref<HTMLHeadingElement>;
const plural = (n: number, one: string, many: string) => n + " " + (n === 1 ? one : many);
const cardClass =
  "card-lift group block w-full rounded-2xl border bg-card p-4 text-left hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function summary({ move, working, waiting }: CaseBoard) {
  const parts = [
    move.length && plural(move.length, "case needs you", "cases need you"),
    working.length && plural(working.length, "is scheduled or on hold", "are scheduled or on hold"),
    waiting.length && plural(waiting.length, "is waiting on the client", "are waiting on the client"),
  ].filter(Boolean);
  if (!parts.length) return "Every balance you added is settled.";
  const last = parts.pop();
  return (parts.length ? parts.join(", ") + " and " + last : last) + ".";
}

function CaseCard({ row }: { row: Case }) {
  const { d, open, overdue, story } = row;
  const due = d.recovery!.intake.dueDate;
  return (
    <button type="button" onClick={() => go(d.id)} className={cardClass}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{d.payer}</span>
        <span className="figure">{money(open)}</span>
      </span>
      <span className="block text-sm text-muted-foreground">{d.name}</span>
      <span className="mt-2.5 block">{story.line}</span>
      <span className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 whitespace-nowrap text-sm">
        <span className={overdue > 0 ? "font-medium text-warning-strong" : "text-muted-foreground"}>
          {overdue > 0
            ? plural(overdue, "day overdue", "days overdue")
            : due
              ? "Due " + shortDate(due)
              : "No due date yet"}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-info-strong">
          {story.cta ?? "Open"}
          <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </span>
    </button>
  );
}

function BankCard({ row }: { row: Case }) {
  const { d, open } = row;
  const c = d.recovery!;
  const last = c.receipts[c.receipts.length - 1];
  return (
    <button type="button" onClick={() => go(d.id)} className={cardClass}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{d.payer}</span>
        <span className="figure text-success-strong">{money(cashReceived(c))}</span>
      </span>
      <span className="block text-sm text-muted-foreground">{d.name}</span>
      <span className="mt-2.5 block text-sm text-muted-foreground">
        {last && "Last credit " + shortDate(last.on) + ". "}
        {open > 0 ? money(open) + " still open." : "Settled."}
      </span>
    </button>
  );
}

export function CollectantBoard({
  rows,
  today,
  title,
  plans,
}: {
  plans?: Plans | null;
  rows: QueueRows;
  today: string;
  title: TitleRef;
}) {
  const data = overviewData(rows);
  const board = caseBoard(rows, today, plans);
  const h1 = "page-title outline-none";
  if (!data.tracked.length) return null;
  const { totals, move, working, waiting, received } = board;
  // The case Collectant would bring up first: one that needs a decision, then one it’s watching.
  const lead = move[0] ?? working[0] ?? waiting[0] ?? received[0];
  const lanes = [
    {
      name: "Your move",
      dot: "bg-primary",
      total: totals.move,
      cases: move,
      empty: "Nothing needs you right now.",
    },
    {
      name: "Collectant is on it",
      dot: "bg-crew-collectant-solid",
      total: totals.working,
      cases: working,
      empty: "Nothing is scheduled or on hold.",
    },
    {
      name: "Waiting on the client",
      dot: "bg-muted-foreground",
      total: totals.waiting,
      cases: waiting,
      empty: "No promises or replies to wait for.",
    },
  ];
  const stats = [
    ["Needs you", money(totals.move), ""],
    ["In progress", money(totals.working + totals.waiting), ""],
    ["Received", money(data.received), "text-success-strong"],
  ];
  return (
    <>
      <section className="grid items-center gap-x-10 gap-y-5 rounded-2xl border bg-card p-5 sm:px-7 xl:grid-cols-[1.2fr_1fr]">
        <header className="min-w-0 scroll-mt-24">
          <h1 ref={title} tabIndex={-1} className={h1}>
            {data.total ? (
              <>
                <Count value={data.total} format={money} step={100} /> to bring home
              </>
            ) : (
              "Nothing left to chase"
            )}
          </h1>
          <p className="mt-1.5 text-muted-foreground">{summary(board)}</p>
        </header>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          {stats.map(([label, value, color]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className={"figure text-xl sm:text-2xl " + color}>{value}</dd>
            </div>
          ))}
          {data.pastDue > 0 && (
            <p className="col-span-full text-sm text-muted-foreground">
              {money(data.pastDue)} is past its due date.
              {data.deductions > 0 && " " + money(data.deductions) + " was confirmed as deducted."}
            </p>
          )}
        </dl>
      </section>
      {lead && (
        <AgentPanel
          wide
          who="collectant"
          pose={lead.story.pose}
          status={lead.story.status}
          say={lead.story.say}
          about={lead.d.payer + ", " + lead.d.name}
          steps={collectantWork(lead.d, today, lead.held, plans)}
          stepsTitle="What I’ve worked out"
          action={
            <Button size="lg" onClick={() => go(lead.d.id)}>
              {lead.story.cta ?? "Open the case"} <ArrowRight />
            </Button>
          }
        />
      )}
      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        {lanes.map((lane) => (
          <section key={lane.name} className="min-w-0 space-y-2.5">
            <LaneHead name={lane.name} dot={lane.dot} total={money(lane.total)} />
            {lane.cases.length ? (
              lane.cases.map((row) => <CaseCard key={row.d.id} row={row} />)
            ) : (
              <Empty>{lane.empty}</Empty>
            )}
          </section>
        ))}
        <section className="min-w-0 space-y-2.5">
          <LaneHead name="In your bank" dot="bg-success" total={money(data.received)} />
          {received.length ? (
            received.slice(0, 4).map((row) => <BankCard key={row.d.id} row={row} />)
          ) : (
            <Empty>Credits you confirm will show here.</Empty>
          )}
        </section>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => go("cases")}>
          See the full list
        </Button>
        {data.upcoming.length > 0 && (
          <Button variant="ghost" className="text-info-strong" onClick={() => go("waiting")}>
            <CalendarClock /> {plural(data.upcoming.length, "scheduled review", "scheduled reviews")}
          </Button>
        )}
      </div>
    </>
  );
}

function LaneHead({ name, dot, total }: { name: string; dot: string; total: string }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3 px-1">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <span className={"size-2 rounded-full " + dot} />
        {name}
      </h2>
      <span className="shrink-0 whitespace-nowrap text-sm tabular-nums text-muted-foreground">
        {total}
      </span>
    </div>
  );
}
function Empty({ children }: { children: string }) {
  return (
    <p className="rounded-2xl border border-dashed px-4 py-5 text-sm text-muted-foreground">
      {children}
    </p>
  );
}
