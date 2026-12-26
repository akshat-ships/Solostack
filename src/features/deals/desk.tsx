"use client";
import { navigateDeal as select, useDealNavigation } from "./use-deal-navigation";
import { useEffect, useRef, useState } from "react";
import { istDateOf } from "@/features/compliance/msme/claim";
import { type ReviewAction } from "./reply";
import { connectionHold, type LinkedClient } from "./connections";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { saveOnce, type ReadBack } from "./save-confirmation";
import { fixedPlan, planSchema, type Plan, type SavedPlan } from "./case-plan";
import { PlanDesk, type Proof } from "./plan-desk";
import type { AskId } from "./autopilot";
import type { Plans } from "./plan-store";
import { needs, type Need } from "./claim-check";
import type { Run, RunSettings } from "./run-store";
import { CopyCheck } from "./draft-card";
import { OutcomePanel } from "./outcome-panel";
import { ImportPanel } from "./import-panel";
import { NativePanel, type InvoiceList } from "./native-panel";
import { projectKey, type SaveBatch } from "./import";
import { CalendarDownload } from "./review-calendar";
import { workQueue, queueFilters, type QueueFilter } from "./recovery";
import { ArrowLeft, Upload, Plus, Search, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  money,
  payerKey,
  replay,
  validateNewAction,
  payerContext,
  creditOwner,
  type Entry,
  type Deal,
  type RecordSet,
} from "./model";
import { shortDate, input, muted, heading, panel, btn, type Submit } from "./form";
import { AgentIntake } from "./agent-intake";
import { Workspace } from "./workspace";

import { CollectantBoard } from "./board";
import { CollectantLimits } from "./limits";
import { CrewFace } from "../crew/crew";
import { isOffer, OfferList } from "./offer-list";
import { AgreementReader } from "./agreement-reader";
import { MyRates, WatchedTerms } from "./offer-tools";
import { sections, type DeskMode } from "./sections";
import { cn } from "@/lib/utils";
import { lookup } from "../products/catalog";

const firstCopy: Record<DeskMode, [string, string]> = {
  collectant: ["Who owes you money?", "Start with one unpaid job. I’ll find out what’s holding it up."],
  negotiator: [
    "What did they offer?",
    "Before you reply, let’s see what the job is really worth to you.",
  ],
  reviewer: [
    "What should I read?",
    "Start with the terms you have. I’ll keep them to compare with the next version.",
  ],
};

type Props = {
  mode?: DeskMode;
  clients?: LinkedClient[];
  fromClient?: LinkedClient;
  invoices?: InvoiceList;
  importRows?: SaveBatch;
  review?: ReviewAction;
  /** Chats and screenshots can be read by the AI, not only by the rules on this device. */
  reader?: boolean;
  incomplete?: boolean;
  initial: RecordSet[];
  today: string;
  readBack?: ReadBack;
  verifyCopy?: (id: string, revision: number, day: string) => Promise<boolean>;
  save?: (id: string, revision: number, entry: Entry) => Promise<boolean>;
  /** Deletes a case for good, with its messages. */
  remove?: (id: string, revision: number) => Promise<boolean>;
  /** Null when plans can't be read. The case page then keeps its older, unsaved plan. */
  plans?: Plans | null;
  savePlan?: (
    id: string,
    revision: number,
    plan: Plan,
    status: SavedPlan["status"],
  ) => Promise<number | null>;
  /** Null while automatic emails are switched off for the site. */
  runs?: Record<string, Run> | null;
  /** Each returns the saved case, or null when it couldn't be saved. */
  runActions?: {
    stop: (id: string) => Promise<Run | null>;
    answer: (id: string, ask: AskId, text: string) => Promise<Run | null>;
  };
};
export function DealDesk({
  mode = "collectant",
  clients = [],
  fromClient,
  incomplete,
  initial,
  today,
  save,
  remove,
  readBack,
  verifyCopy,
  review,
  reader,
  invoices,
  importRows,
  plans: loaded,
  savePlan,
  runs: loadedRuns,
  runActions,
}: Props) {
  const [runs, setRuns] = useState(loadedRuns ?? {});
  const [plans, setPlans] = useState<Plans>(loaded ?? {});
  const [records, setRecords] = useState(() => initial.map(replay));
  const [added, setAdded] = useState(0);
  const [stale, setStale] = useState(false);
  const updates = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (!save) return;
    const checkDay = () => {
      if (istDateOf() !== today) setStale(true);
    };
    const onReturn = (event: PageTransitionEvent) => {
      if (event.persisted) setStale(true);
    };
    checkDay();
    const timer = window.setInterval(checkDay, 30000);
    window.addEventListener("focus", checkDay);
    window.addEventListener("pageshow", onReturn);
    if (typeof BroadcastChannel !== "undefined") {
      updates.current = new BroadcastChannel("stackivo-deals-refresh");
      updates.current.onmessage = () => setStale(true);
    }
    return () => {
      updates.current?.close();
      updates.current = null;
      window.clearInterval(timer);
      window.removeEventListener("focus", checkDay);
      window.removeEventListener("pageshow", onReturn);
    };
  }, [today, save]);
  const canImport = (!save || !!importRows) && !incomplete && invoices !== null;
  const view = useDealNavigation(records, !!fromClient, canImport);
  const section = sections.find((s) => s.id === view);
  const offers = mode !== "collectant";
  const tool = offers && view === (mode === "negotiator" ? "rates" : "watch");
  const id = section || ["terms", "products", "rates", "watch"].includes(view) ? "" : view;
  const product = lookup(mode)!;
  const overview = mode === "collectant" && !id && !view;
  const outcomes = view === "outcomes";
  const limits = view === "limits";
  const list = offers && !view;
  // With nothing to show yet, the agent goes straight to taking on the first job.
  const first = (overview && !records.some((d) => d.recovery)) || (list && !records.some(isOffer));
  const filter: QueueFilter =
    view === "cases"
      ? "All"
      : (queueFilters.find((q) => q.toLowerCase() === view) ?? (offers ? "Terms" : "All"));
  const title = useRef<HTMLHeadingElement>(null);

  const [query, setQuery] = useState({ filter, text: "" });
  const search = query.filter === filter ? query.text : "";
  const setSearch = (text: string) => setQuery({ filter, text });
  const [back, setBack] = useState<{
    id: string;
    view: string;
    title: string;
  }>();
  if (back && back.id !== id) setBack(undefined);
  const current = records.find((d) => d.id === id);
  const repeatFrom = id.startsWith("repeat:") ? records.find((d) => d.id === id.slice(7)) : undefined;
  const version = current?.entries.length;
  const [arrived, setArrived] = useState({ id, version });
  if (arrived.id !== id) setArrived({ id, version });
  const previous = useRef({ view, version });
  useEffect(() => {
    if (previous.current.view !== view || previous.current.version !== version) {
      title.current?.focus({ preventScroll: true });
      title.current?.closest("header")?.scrollIntoView({ block: "start" });
      previous.current = { view, version };
    }
  }, [view, version]);
  const invoiceKeys = new Set(invoices?.references);
  const overlap = current && invoiceKeys.has(payerKey(current.name));
  const rows = workQueue(records, today, clients, incomplete, invoiceKeys, invoices === null);
  const filtered = rows.filter(
    ({ d, queue }) =>
      (filter === "All" || filter === queue) &&
      (d.name + " " + d.payer).toLowerCase().includes(search.trim().toLowerCase()),
  );

  const offerCopy = {
    negotiator: {
      list: "Offers",
      tool: { id: "rates", title: "My rates" },
      add: "Check an offer",
      heading: "Offers and what they’re worth to you",
      line: "Your lowest fee is private. Clients never see it.",
      toolHeading: "What you need to earn",
      toolLine: "Work out the lowest hourly rate worth saying yes to. Only you see this.",
    },
    reviewer: {
      list: "Reviews",
      tool: { id: "watch", title: "Terms I watch" },
      add: "Check new terms",
      heading: "Everything I’ve read for you",
      line: "Add terms from an email, a chat or a contract. I compare them with what you had before.",
      toolHeading: "Where I raise my hand",
      toolLine: "These are the terms I look for each time.",
    },
  }[mode === "reviewer" ? "reviewer" : "negotiator"];
  const tabs = offers
    ? [
        { id: "", title: offerCopy.list, on: !current && !tool },
        ...(current ? [{ id: current.id, title: current.payer, on: true }] : []),
        { ...offerCopy.tool, on: tool },
      ]
    : [
        { id: "", title: "Cases", on: !current && !outcomes && !limits },
        ...(current ? [{ id: current.id, title: current.payer, on: true }] : []),
        { id: "outcomes", title: "Outcomes", on: outcomes },
        { id: "limits", title: "My limits", on: limits },
      ];

  async function addBatch(batch: RecordSet[]) {
    const originalUrl = window.location.href;
    const created = batch.map(replay);
    if (save) {
      if (invoices === null) throw Error("Reload to check Stackivo invoices before importing balances.");
      if (
        !importRows ||
        stale ||
        today !== istDateOf() ||
        !(await saveOnce(() => importRows(batch), readBack, [...created, ...records], today))
      ) {
        setStale(true);
        return;
      }
      updates.current?.postMessage("refresh");
    }
    setRecords((old) => [...created, ...old]);
    if (window.location.href !== originalUrl) return;
    setAdded(created.length);
    setSearch("");
    select("cases", true);
  }
  const submit: Submit = async (change) => {
    const originalUrl = window.location.href;
    const trackedName =
      change.type === "start" && change.opening
        ? change.name
        : change.type === "collect"
          ? current?.name
          : null;
    if (trackedName && invoiceKeys.has(payerKey(trackedName))) {
      throw Error(
        "This reference matches an open Stackivo invoice. Use Invoices you sent for that invoice or give this separate project a distinct reference.",
      );
    }
    if (
      change.type === "start" &&
      records.some((d) => projectKey(d.payer, d.name) === projectKey(change.payer, change.name))
    )
      throw Error("This project already exists. Open the existing deal.");
    if (change.type === "update" && change.action === "receipt") {
      const owner = creditOwner(records, change.source);
      if (owner)
        throw Error(
          "This credit is already recorded on " + owner.name + ". Check that entry before continuing.",
        );
    }
    if (save && (stale || today !== istDateOf())) {
      setStale(true);
      return;
    }
    const entry = { change, on: today };
    const key = current?.id ?? crypto.randomUUID();
    const prior = current?.entries ?? [];
    if (current) validateNewAction(current, entry);
    const next = replay({ id: key, entries: [...prior, entry] });
    if (save) {
      const confirmed = await saveOnce(
        () => save(key, prior.length, entry),
        readBack,
        [next, ...records.filter((d) => d.id !== key)],
        today,
      );
      if (!confirmed) {
        setStale(true);
        return;
      }
      updates.current?.postMessage("refresh");
    }
    setRecords((old) => [next, ...old.filter((d) => d.id !== key)]);
    if (!current && window.location.href === originalUrl) select(key, true);
  };
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);
  const what = current?.recovery ? "case" : mode === "reviewer" ? "review" : "offer";
  async function deleteCurrent(d: Deal) {
    const running = runs[d.id]?.state === "on";
    const ok = await confirm({
      title: `Delete this ${what}?`,
      description: `${d.name} for ${d.payer}, everything recorded on it and every message will be gone for good.${running ? " The emails stop too." : ""}${runs[d.id] ? " If the client emailed me to stop, I’ll still remember that." : ""}`,
      confirmLabel: "Delete",
      variant: "destructive",
    });
    if (!ok) return;
    if (save) {
      setDeleting(true);
      const gone = !!remove && (await remove(d.id, d.entries.length).catch(() => false));
      setDeleting(false);
      if (!gone) return setStale(true);
      updates.current?.postMessage("refresh");
    }
    select("", true);
    setRecords((old) => old.filter((x) => x.id !== d.id));
  }
  const keepRun = async (id: string, saved: Promise<Run | null>) => {
    const run = await saved;
    if (!run) throw Error("I couldn’t save that. Reload the page and try again.");
    updates.current?.postMessage("refresh");
    setRuns((old) => ({ ...old, [id]: run }));
  };
  const sampleRun = async (id: string, change: Partial<Run>): Promise<Run> => {
    const none = { token: "sample", state: "on", settings: {}, mails: [], asks: [], next_on: null };
    const revision = (runs[id]?.revision ?? 0) + 1;
    return { ...none, ...runs[id], ...change, deal_id: id, revision } as Run;
  };
  const planned: Plans = Object.fromEntries(
    Object.entries(plans).map(([id, plan]) => [id, { ...plan, run: runs[id] }]),
  );
  const planDesk = (!save || (loaded && savePlan)) && {
    plans: planned,
    runs:
      save && !(loadedRuns && runActions)
        ? null
        : {
            start: async (d: Deal, settings: RunSettings, proof: Proof) => {
              if (!save) return keepRun(d.id, sampleRun(d.id, { settings, state: "on" }));
              const res = await fetch("/api/collectant/start", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: d.id, settings, proof: proof.text, images: proof.images }),
              }).catch(() => null);
              if (res?.status === 429)
                throw Error("That’s a lot of tries for one hour. Try again later.");
              const got = (res?.ok ? await res.json().catch(() => null) : null) as
                { run: Run } | { needs: Need[] } | null;
              // Saying exactly what is missing, so nobody has to guess what to add.
              if (got && "needs" in got) throw Error(got.needs.map((n) => needs[n]).join(" "));
              return keepRun(d.id, Promise.resolve(got?.run ?? null));
            },
            stop: (d: Deal) =>
              keepRun(d.id, save ? runActions!.stop(d.id) : sampleRun(d.id, { state: "off" })),
            answer: (d: Deal, ask: AskId, text: string) =>
              keepRun(d.id, save ? runActions!.answer(d.id, ask, text) : sampleRun(d.id, {})),
          },
    demo: !save,
    make: async (deal: Deal, chat: string) => {
      const sent = plans[deal.id]?.plan.steps.filter((s) => s.state === "sent") ?? [];
      // The sample has nothing to send and nobody signed in, so it shows the standard plan.
      if (!save) return fixedPlan(deal, today, sent);
      const res = await fetch("/api/collectant/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deal.id, chat }),
      }).catch(() => null);
      if (res?.status === 429) throw Error("That’s a lot of plans for one hour. Try again later.");
      const plan = res?.ok ? planSchema.safeParse(await res.json().catch(() => null)) : null;
      // No connection to the planner still leaves something useful to approve.
      return plan?.success ? plan.data : fixedPlan(deal, today, sent);
    },
    save: async (deal: Deal, plan: Plan, status: SavedPlan["status"]) => {
      let revision: number | null = (plans[deal.id]?.revision ?? 0) + 1;
      if (save) {
        if (today !== istDateOf()) return setStale(true);
        revision = await savePlan!(deal.id, plans[deal.id]?.revision ?? 0, plan, status);
        if (!revision) throw Error("I couldn’t save the plan. Reload the page and try again.");
        updates.current?.postMessage("refresh");
      }
      const next = { plan, status, revision };
      setPlans((old) => ({ ...old, [deal.id]: next }));
    },
  };
  if (stale)
    return (
      <section className={panel} role="alert">
        <h1 className={heading}>Refresh your deals</h1>
        <p>
          We couldn’t confirm the latest balance, contact permissions or save. Reload and check the
          current record before recording another credit or following up.
        </p>
        <Button className={btn} onClick={() => window.location.reload()}>
          Reload deals
        </Button>
      </section>
    );

  return (
    <div
      data-clarity-mask="true"
      className="ph-no-capture mx-auto max-w-7xl space-y-6 [overflow-wrap:anywhere]"
    >
      {incomplete && (
        <p role="alert" className="rounded-lg bg-warning-subtle p-4 text-warning-strong">
          Some records need repair. Totals exclude them. Check your original records before following up.
        </p>
      )}
      {invoices === null && (
        <p role="alert" className="text-sm text-warning-strong">
          Invoice matching is unavailable. You can record individual balances and credits. Check for
          duplicates first. Imports and follow-ups are paused until the invoice list reloads.
        </p>
      )}
      {/* On wider screens the product sidebar names the agent and lists its pages,
          so only the actions stay, level with the page title. */}
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-5 gap-y-3",
          id
            ? "md:hidden"
            : overview && !first
              ? "md:justify-end"
              : "md:relative md:z-10 md:-mb-[4.25rem] md:min-h-11",
        )}
      >
        <div className="flex items-center gap-3 md:hidden">
          <CrewFace who={mode} />
          <p className="leading-tight">
            <span className="block font-display text-lg font-bold tracking-tight">{product.name}</span>
            <span className="text-xs text-muted-foreground">by Stackivo</span>
          </p>
        </div>
        <nav aria-label={product.name} className="flex max-w-full gap-1 overflow-x-auto md:hidden">
          {tabs.map((tab) => (
            <button
              key={tab.title}
              type="button"
              aria-current={tab.on ? "page" : undefined}
              onClick={() => select(tab.id)}
              className="min-h-11 max-w-48 shrink-0 truncate rounded-full px-4 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=page]:bg-secondary aria-[current=page]:text-foreground"
            >
              {tab.title}
            </button>
          ))}
        </nav>
        {!id && (
          <div className="ml-auto flex flex-wrap gap-2">
            {canImport && !offers && (
              <Button
                variant="outline"
                onClick={() => {
                  setAdded(0);
                  select("import");
                }}
              >
                <Upload /> Import
              </Button>
            )}
            {!first && (
              <Button onClick={() => select("new")}>
                <Plus /> {offers ? offerCopy.add : "Add unpaid work"}
              </Button>
            )}
          </div>
        )}
      </div>
      {id && (
        <Button
          variant="ghost"
          className="-ml-3 px-3"
          onClick={() => select(back?.id === id ? back.view : "", true)}
        >
          <ArrowLeft />
          {back?.id === id ? back.title : offers ? offerCopy.list : "Cases"}
        </Button>
      )}
      {(!overview || first) && (
        <header className="scroll-mt-24 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 ref={title} tabIndex={-1} className="page-title outline-none">
              {current?.name ??
                (first
                  ? firstCopy[mode][0]
                  : id === "import"
                    ? "Import unpaid work"
                    : id
                      ? offers
                        ? offerCopy.add
                        : "Add work"
                      : offers
                        ? tool
                          ? offerCopy.toolHeading
                          : list
                            ? offerCopy.heading
                            : (section?.title ?? "All deals")
                        : outcomes
                          ? "What actually came back"
                          : limits
                            ? "What I do, and what I leave to you"
                            : view === "terms"
                              ? "Offers & terms"
                              : (section?.title ?? "Cases"))}
            </h1>
            <p className="mt-1.5 text-muted-foreground">
              {current?.payer ??
                (first
                  ? firstCopy[mode][1]
                  : id
                    ? "Start with the details you already have."
                    : offers
                      ? tool
                        ? offerCopy.toolLine
                        : list
                          ? offerCopy.line
                          : "Every balance, offer and agreed term in one list."
                      : outcomes
                        ? "Only money you confirmed in your bank counts here."
                        : limits
                          ? "You’re in charge. These rules protect you and your clients, so they’re always on."
                          : "Every balance, offer and agreed term in one list.")}
            </p>
          </div>
          {current && !current.recovery && (
            <div className="ml-auto text-right">
              <p className={muted}>Current fee</p>
              <p className="figure text-2xl">{money(current.offer.fee)}</p>
            </div>
          )}
        </header>
      )}
      {current ? (
        <CopyCheck.Provider
          value={
            save
              ? async () => {
                  const ok =
                    !!verifyCopy &&
                    (await verifyCopy(current.id, current.entries.length, today).catch(() => false));
                  if (!ok) setStale(true);
                  return ok;
                }
              : null
          }
        >
          <PlanDesk.Provider value={planDesk || null}>
            <Workspace
              mode={mode}
              opened={arrived.version === version}
              key={mode + id + ":" + current.entries.length}
              d={current}
              save={submit}
              today={today}
              review={review}
              invoiceOverlap={overlap}
              hold={
                incomplete
                  ? "Some entries are missing. Keep outreach on hold until the history is complete."
                  : invoices === null
                    ? "Check Invoices you sent before contacting this payer."
                    : connectionHold(current, clients)
              }
              context={payerContext(records, current)}
              repeat={() => select("repeat:" + current.id)}
            />
            {(!save || remove) && (
              <Button
                variant="ghost"
                className={cn(btn, "text-muted-foreground")}
                disabled={deleting}
                onClick={() => deleteCurrent(current)}
              >
                Delete this {what}
              </Button>
            )}
          </PlanDesk.Provider>
        </CopyCheck.Provider>
      ) : id === "import" ? (
        <ImportPanel
          demo={!save}
          invoices={invoices?.references ?? []}
          today={today}
          existing={records}
          commit={addBatch}
        />
      ) : id ? (
        <>
          {mode === "reviewer" && <AgreementReader />}
          <AgentIntake
            key={mode + id}
            mode={mode}
            startOffer={offers}
            linked={id === "linked" ? fromClient : clients.find((c) => c.id === repeatFrom?.clientId)}
            save={submit}
            payer={repeatFrom?.payer}
            demo={!save && !repeatFrom}
            reader={reader}
            today={today}
            cases={records}
            open={select}
          />
        </>
      ) : (
        <>
          {added > 0 && (
            <div
              role="status"
              className="flex items-center justify-between gap-4 rounded-lg border bg-card px-4 text-sm"
            >
              Added {added} {added === 1 ? "balance" : "balances"}. No messages were sent.
              <Button variant="ghost" className={btn} onClick={() => setAdded(0)}>
                Dismiss
              </Button>
            </div>
          )}
          {first && mode === "reviewer" && <AgreementReader />}
          {first && (
            <AgentIntake
              mode={mode}
              startOffer={offers}
              save={submit}
              demo={!save}
              reader={reader}
              today={today}
              cases={records}
              open={select}
            />
          )}
          {tool ? (
            mode === "negotiator" ? (
              <MyRates />
            ) : (
              <WatchedTerms />
            )
          ) : list ? (
            <OfferList
              mode={mode === "reviewer" ? "reviewer" : "negotiator"}
              records={records}
              open={select}
              otherHref={save && (mode === "reviewer" ? "/dashboard/negotiator" : "/dashboard/reviewer")}
            />
          ) : limits ? (
            <CollectantLimits records={records} open={select} />
          ) : overview || outcomes ? (
            <>
              {overview && (
                <CollectantBoard
                  rows={rows}
                  today={today}
                  title={title}
                  plans={planDesk ? planned : null}
                />
              )}
              {outcomes &&
                !incomplete &&
                (records.some((d) => d.recovery) ? (
                  <OutcomePanel records={records} today={today} />
                ) : (
                  <p className={panel}>Track a payment to see recovery outcomes.</p>
                ))}
              {(invoices === null || !!invoices?.references.length) && (
                <NativePanel invoices={invoices ?? null} records={records} />
              )}
            </>
          ) : (
            <>
              <section className="overflow-hidden rounded-2xl border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                  <div className="flex flex-wrap gap-1">
                    {queueFilters.map((f) => (
                      <Button
                        key={f}
                        variant={filter === f ? "secondary" : "ghost"}
                        className={btn + " px-1.5 text-xs sm:px-3 sm:text-sm"}
                        aria-pressed={filter === f}
                        onClick={() => {
                          setSearch("");
                          select(f === "All" ? "cases" : f.toLowerCase());
                        }}
                      >
                        {f}
                      </Button>
                    ))}
                  </div>
                  <label className="relative w-full min-w-0 sm:w-auto">
                    <Search className="absolute left-3 top-3 size-5 text-muted-foreground" />
                    <input
                      type="search"
                      aria-label="Search deals"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className={input + " pl-10"}
                      placeholder="Search deals"
                    />
                  </label>
                </div>
                {filter === "Waiting" && filtered.some((r) => r.review) && (
                  <CalendarDownload rows={filtered} today={today} />
                )}
                {filtered.length === 0 && (
                  <div className="space-y-2 p-6">
                    <h2 className={heading}>
                      {records.length
                        ? "No matching deals"
                        : offers
                          ? "Start with a client offer"
                          : "Start with an unpaid project"}
                    </h2>
                    <p className={muted}>
                      {records.length
                        ? "Try a different client or filter."
                        : offers
                          ? "Enter the fee and deliverables from your client’s brief."
                          : "Track a payment or record a new offer to get started."}
                    </p>
                  </div>
                )}
                {filtered.length > 0 && (
                  <div className="hidden grid-cols-3 gap-3 border-b bg-background px-6 py-3 text-xs font-medium text-muted-foreground sm:grid">
                    <span>Project and payer</span>
                    <span>Next action</span>
                    <span className="pr-7 text-right">Amount</span>
                  </div>
                )}
                <div className="divide-y">
                  {filtered.map(({ d, title, open, queue, review, overdue }) => (
                    <button
                      key={d.id}
                      className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 p-4 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-3 sm:px-6"
                      onClick={() => {
                        setBack({
                          id: d.id,
                          view,
                          title: section?.title || (view === "terms" ? "Offers & terms" : "Cases"),
                        });
                        select(d.id);
                      }}
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold">{d.name}</span>
                        <span className={muted}>{d.payer}</span>
                      </span>
                      <span className="col-span-2 row-start-2 text-sm text-info-strong sm:col-span-1 sm:row-start-auto">
                        {title}
                        <span className="block text-xs text-muted-foreground">
                          {queue === "Today"
                            ? overdue > 0
                              ? overdue + (overdue === 1 ? " day past due" : " days past due")
                              : "Review today"
                            : queue === "Waiting"
                              ? review
                                ? "Review " + shortDate(review)
                                : "On hold"
                              : null}
                        </span>
                      </span>
                      <span className="flex items-center justify-between gap-3 sm:justify-end">
                        <span className="figure text-right">
                          {money(d.recovery ? open : d.offer.fee)}
                          <span className="block font-sans text-xs font-normal tracking-normal text-muted-foreground">
                            {d.recovery ? "Remaining" : "Fee"}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
        </>
      )}
      <p className={muted}>
        {!save && "Fictional data · Changes reset on refresh. "}Manual records only. No automatic
        messages or bank verification.
      </p>
    </div>
  );
}
