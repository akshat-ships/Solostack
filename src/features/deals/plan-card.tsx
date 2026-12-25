"use client";
import { useContext, useEffect, useRef, useState } from "react";
import { Check, Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  agreed,
  canPlan,
  markSent,
  nextStep,
  outOfDate,
  stepTitle,
  strong,
  wording,
  type Plan,
  type Step,
} from "./case-plan";
import type { Move } from "./collect-rules";
import { Reply } from "./draft-card";
import { btn, heading, input, muted, panel, shortDate, type Submit } from "./form";
import { validateNewAction, type Deal } from "./model";
import { PlanDesk, recentChat, type Proof } from "./plan-desk";
import { emptyRun, RunPanel, runSettings, RunSetup } from "./run-panel";
import { runOf, type RunSettings } from "./run-store";
import { LIMITS } from "./work-reading";

type Props = { deal: Deal; today: string; restricted: boolean; save: Submit };

/** The whole follow-up, approved once: why the money is stuck, then each message and its day. */
export function PlanCard({ deal, today, restricted, save }: Props) {
  const desk = useContext(PlanDesk)!;
  const saved = desk.plans[deal.id];
  const [draft, setDraft] = useState<Plan>();
  const [chat, setChat] = useState(() => recentChat(deal));
  const [given] = useState(!!chat);
  const [busy, setBusy] = useState<"" | "making" | "saving">("");
  const [problem, setProblem] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  // Each button replaces the card, so the reader is taken to its new heading.
  const view = draft ? "draft" : saved ? saved.status + saved.revision : "none";
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current !== view) title.current?.focus();
    shown.current = view;
  }, [view]);

  async function work(kind: "making" | "saving", job: () => Promise<void>) {
    if (busy) return;
    setBusy(kind);
    setProblem("");
    try {
      await job();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "That didn’t work. Try again.");
    } finally {
      setBusy("");
    }
  }
  const make = () => work("making", async () => setDraft(await desk.make(deal, chat)));
  const active = saved?.status === "approved" ? saved.plan : null;
  const run = desk.runs ? runOf(desk.plans, deal.id) : undefined;

  const alert = problem && (
    <p role="alert" className="text-sm text-destructive-strong">
      {problem}
    </p>
  );

  // A case that runs by itself carries on through replies, so it comes before every other state.
  if (run && !draft)
    return (
      <RunPanel
        key={run.revision}
        run={run}
        payer={deal.payer}
        today={today}
        demo={desk.demo}
        held={restricted || !!deal.recovery?.policy.paused}
        busy={!!busy}
        title={title}
        alert={alert}
        answer={(id, text) => work("saving", () => desk.runs!.answer(deal, id, text))}
        stop={() => work("saving", () => desk.runs!.stop(deal))}
      />
    );

  if (!canPlan(deal, today, restricted))
    return active ? (
      <section className={panel}>
        <h2 className={heading}>Your plan is on hold</h2>
        <p className="text-muted-foreground">
          Something else comes first on this case. Don’t send the next message until that’s sorted.
        </p>
      </section>
    ) : null;

  if (draft)
    return (
      <Draft
        key={JSON.stringify(draft.steps.map((s) => s.message))}
        plan={draft}
        demo={desk.demo}
        title={title}
        busy={!!busy}
        alert={alert}
        again={() => setDraft(undefined)}
        auto={!!desk.runs}
        chat={chat}
        approve={(plan, settings, proof) =>
          work("saving", async () => {
            await desk.save(deal, plan, "approved");
            // Approving also says this is the right person to ask, so it isn't asked again.
            const permission = {
              type: "update",
              action: "authorize",
              source: "Follow-up plan approved",
            } as const;
            if (deal.recovery!.contact !== "authorized") await save(permission);
            if (settings) await desk.runs!.start(deal, settings, proof);
            setDraft(undefined);
          })
        }
      />
    );

  if (active && !outOfDate(active, deal))
    return (
      <Running
        plan={active}
        payer={deal.payer}
        today={today}
        title={title}
        busy={!!busy}
        alert={alert}
        stop={() => work("saving", () => desk.save(deal, active, "stopped"))}
        again={make}
        sent={() =>
          work("saving", async () => {
            await desk.save(deal, markSent(active, today), "approved");
            const log = {
              type: "update",
              action: "sent",
              source: "Plan: " + stepTitle[nextStep(active)!.move],
            } as const;
            try {
              validateNewAction(deal, { on: today, change: log });
            } catch {
              // The case has its own reason not to count this as a request. The plan still has it.
              return;
            }
            await save(log);
          })
        }
      />
    );

  return (
    <section className={panel} aria-busy={busy === "making"}>
      <div className="space-y-1.5">
        <h2
          ref={title}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight outline-none sm:text-2xl"
        >
          {active ? "Things changed, so let’s plan again" : "Let me plan the follow-ups"}
        </h2>
        <p className="text-muted-foreground">
          I’ll work out what’s blocking the money and write every message, with a day for each. You
          approve it once.
        </p>
      </div>
      {given ? (
        <p className={muted}>I’ll use the chat you just gave me.</p>
      ) : (
        <label className="grid gap-1.5 text-sm font-medium">
          Paste the latest messages, if you have them
          <textarea
            rows={3}
            value={chat}
            maxLength={LIMITS.text}
            disabled={!!busy}
            onChange={(e) => setChat(e.target.value)}
            placeholder="The more I see, the better the plan."
            className={cn(input, "py-3")}
          />
        </label>
      )}
      {alert}
      <div>
        <Button className={btn} size="lg" disabled={!!busy} onClick={make}>
          {busy === "making" && <Loader2 className="motion-safe:animate-spin" />}
          {busy === "making" ? "Planning, up to a minute…" : "Make the plan"}
        </Button>
      </div>
      <p className={muted}>
        {desk.demo
          ? "This is a sample, so nothing you type here is sent anywhere."
          : "This case and any chat you add go to our AI provider, Isoquant. We ask them to keep nothing, and we don’t save the chat."}
      </p>
    </section>
  );
}

function When({ step }: { step: Step }) {
  return (
    <p className={muted}>
      {shortDate(step.on)} · to {step.to}
    </p>
  );
}

function Draft({
  plan,
  demo,
  title,
  busy,
  alert,
  auto,
  chat,
  approve,
  again,
}: {
  demo: boolean;
  auto: boolean;
  plan: Plan;
  title: React.RefObject<HTMLHeadingElement | null>;
  busy: boolean;
  alert: React.ReactNode;
  /** The chat used for the plan, which often backs up the claim too. */
  chat: string;
  approve: (plan: Plan, settings: RunSettings | null, proof: Proof) => void;
  again: () => void;
}) {
  const [steps, setSteps] = useState(plan.steps);
  const [editing, setEditing] = useState<number[]>([]);
  const [yes, setYes] = useState<Move[]>([]);
  const ready = agreed({ ...plan, steps }, yes);
  const blank = steps.some((s) => !s.message.trim());
  const [form, setForm] = useState({ ...emptyRun, proof: chat });
  const settings = form.on && ready ? runSettings(form, ready) : null;
  return (
    <section className={panel}>
      <div className="space-y-1.5">
        <h2
          ref={title}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight outline-none sm:text-2xl"
        >
          Here’s the plan
        </h2>
        <p className="text-muted-foreground">{plan.why}</p>
      </div>
      {(plan.by === "rules" || !plan.checked) && (
        <p className="rounded-lg bg-warning-subtle px-4 py-3 text-sm text-warning-strong">
          {demo
            ? "This sample shows my standard plan. In your workspace, I write one for the exact case."
            : plan.by === "rules"
              ? "I couldn’t write a plan for this exact case right now, so this is my standard one. Read each message before you approve."
              : "I couldn’t double-check these messages this time. Read each one before you approve."}
        </p>
      )}
      <ol className="divide-y rounded-2xl border">
        {steps.map((s, i) =>
          s.state === "sent" ? null : (
            <li key={i} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{stepTitle[s.move]}</h3>
                  <When step={s} />
                </div>
                {!editing.includes(i) && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="size-11 shrink-0 p-0"
                    aria-label={"Change the message: " + stepTitle[s.move]}
                    disabled={busy}
                    onClick={() => setEditing((old) => [...old, i])}
                  >
                    <Pencil />
                  </Button>
                )}
              </div>
              {editing.includes(i) ? (
                <textarea
                  autoFocus
                  rows={5}
                  maxLength={1200}
                  aria-label={"Message: " + stepTitle[s.move]}
                  value={wording(s)}
                  disabled={busy}
                  onChange={(e) =>
                    setSteps((old) =>
                      old.map((x, n) => (n === i ? { ...x, message: e.target.value } : x)),
                    )
                  }
                  className={cn(input, "py-3 leading-relaxed")}
                />
              ) : (
                <p className="whitespace-pre-wrap leading-relaxed">{wording(s)}</p>
              )}
              {strong.includes(s.move) && (
                <label className="flex min-h-11 items-center gap-3 rounded-lg bg-muted px-4 py-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-primary"
                    checked={yes.includes(s.move)}
                    disabled={busy}
                    onChange={(e) =>
                      setYes((old) =>
                        e.target.checked ? [...old, s.move] : old.filter((m) => m !== s.move),
                      )
                    }
                  />
                  This could upset them. Tick it if you’re fine with it, or I’ll leave it out.
                </label>
              )}
            </li>
          ),
        )}
      </ol>
      {auto && (
        <RunSetup
          plan={{ ...plan, steps }}
          value={form}
          demo={demo}
          disabled={busy}
          onChange={setForm}
        />
      )}
      {alert}
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          className={btn}
          disabled={busy || blank || !ready || (form.on && !settings)}
          onClick={() => ready && approve(ready, settings, { text: form.proof, images: form.images })}
        >
          {busy ? <Loader2 className="motion-safe:animate-spin" /> : <Check />}
          {busy && form.on ? "Checking your claim…" : "Approve the plan"}
        </Button>
        <Button size="lg" variant="ghost" className={btn} disabled={busy} onClick={again}>
          Start over
        </Button>
      </div>
      <p className={muted}>
        By approving, you confirm these go to the people who handle this payment.{" "}
        {form.on
          ? "The first email goes out on its day."
          : "Nothing is sent automatically. I’ll have each message ready on its day, and you send it."}
      </p>
    </section>
  );
}

function Running({
  plan,
  payer,
  today,
  title,
  busy,
  alert,
  sent,
  stop,
  again,
}: {
  plan: Plan;
  payer: string;
  today: string;
  title: React.RefObject<HTMLHeadingElement | null>;
  busy: boolean;
  alert: React.ReactNode;
  sent: () => void;
  stop: () => void;
  again: () => void;
}) {
  const next = nextStep(plan);
  const due = !!next && next.on <= today;
  return (
    <section className={panel}>
      <div className="space-y-1.5">
        <h2
          ref={title}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight outline-none sm:text-2xl"
        >
          {!next
            ? "The plan has run its course"
            : due
              ? stepTitle[next.move]
              : "Next message on " + shortDate(next.on)}
        </h2>
        <p className="text-muted-foreground">
          {!next
            ? `You’ve sent every message and ${payer} still hasn’t paid. I can’t promise that more messages will change that. You can plan one more round, or write this one off and ask them for an advance next time.`
            : due
              ? `This is today’s step. It goes to ${next.to}.`
              : "Nothing to do until then. If they reply, tell me below and I’ll change course."}
        </p>
      </div>
      {next && due && (
        <>
          <Reply key={next.message} label={"Message to " + next.to} whatsapp>
            {wording(next)}
          </Reply>
          <Button size="lg" className={btn} variant="secondary" disabled={busy} onClick={sent}>
            <Check /> I’ve sent this
          </Button>
        </>
      )}
      <details className="rounded-lg border px-3">
        <summary className="cursor-pointer py-3 text-sm font-medium">See the whole plan</summary>
        <p className="pb-3 text-muted-foreground">{plan.why}</p>
        <ol className="divide-y border-t">
          {plan.steps.map((s, i) => (
            <li key={i} className="space-y-1 py-4">
              <p className="font-semibold">
                {stepTitle[s.move]}
                {s.state === "sent" && (
                  <span className="ml-2 text-sm font-semibold text-success-strong">Sent</span>
                )}
              </p>
              <When step={s} />
              <p className="whitespace-pre-wrap leading-relaxed">{wording(s)}</p>
            </li>
          ))}
        </ol>
      </details>
      {alert}
      <div className="flex flex-wrap gap-2">
        <Button className={btn} variant="outline" disabled={busy} onClick={again}>
          {busy && <Loader2 className="motion-safe:animate-spin" />}
          {next ? "Plan it again" : "Plan one more round"}
        </Button>
        <Button className={btn} variant="ghost" disabled={busy} onClick={stop}>
          Stop the plan
        </Button>
      </div>
    </section>
  );
}
