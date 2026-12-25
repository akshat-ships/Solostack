import { daysBetween } from "../collections/ageing";
import { MOST, next, sameOffice, sentStep, toRecord, type AskId, type Mail } from "./autopilot";
import { connectionHold, type LinkedClient } from "./connections";
import { remainingCash } from "../collections/collectant-workflow";
import { payerContext, payerKey, replay, type Deal } from "./model";
import { readPlans, writePlan } from "./plan-store";
import { freshText, type Reading } from "./reply-reading";
import { readWorkspace, writeDeal, type DealDb } from "./repository";
import { readRun, writeRun, type Run, type RunKey, type RunMail } from "./run-store";

export type Tools = {
  today: string;
  /** Null when the AI can't answer. The reply then waits, and nothing is sent meanwhile. */
  read: (text: string, lastSent: string) => Promise<Reading | null>;
  /** False only when the email certainly didn't leave, because then it is written again. */
  send: (mail: {
    run: Run;
    key: RunKey;
    id: string;
    to: string;
    subject: string;
    text: string;
    planned: boolean;
  }) => Promise<boolean>;
  tell: (key: RunKey, ask: AskId, deal: Deal) => Promise<void>;
  links: (org: string, ids: string[]) => Promise<LinkedClient[]>;
  /** References on open Stackivo invoices, which have their own reminders. */
  invoices: (org: string) => Promise<string[]>;
};

/** A client's message for one case, saved once however many times it arrives. */
export async function receive(
  db: DealDb,
  key: RunKey,
  mail: { id: string; from: string; text: string },
  today: string,
): Promise<"saved" | "known" | "failed"> {
  // A scheduled run may be saving at the same moment, so try again on the newer version.
  for (let attempt = 0; attempt < 4; attempt++) {
    const run = await readRun(db, key);
    if (!run) return "failed";
    if (run.mails.some((m) => m.id === mail.id)) return "known";
    const text = freshText(mail.text) || "(no text)";
    const entry: RunMail = { id: mail.id, dir: "in", on: today, from: mail.from, text };
    if (await writeRun(db, key, run, { mails: [...run.mails, entry], next_on: today })) return "saved";
  }
  return "failed";
}

const known = (run: Run, from = "") =>
  [run.settings.email, run.settings.brand ?? "", ...run.mails.map((m) => m.to ?? "")].some(
    (a) => a.includes("@") && sameOffice(a, from),
  );

/**
 * Moves one case as far as it can go today: reads new replies, records what they say, then sends
 * one message, asks the creator one thing, or waits. Every step is saved before the next, so a
 * run that stops half way carries on without sending anything twice.
 */
export async function runCase(db: DealDb, key: RunKey, tools: Tools): Promise<string> {
  const { today } = tools;
  const { deal_id, ...scope } = key;
  const tomorrow = new Date(Date.parse(today) + 864e5).toISOString().slice(0, 10);
  let run = await readRun(db, key);
  if (!run || run.state !== "on") return "off";

  const save = async (change: Parameters<typeof writeRun>[3]) => {
    const saved = await writeRun(db, key, run!, change);
    if (!saved) throw new Error("This case changed while it was running.");
    run = saved;
  };
  const record = async (change: ReturnType<typeof toRecord>[number], deal: Deal) =>
    writeDeal(db, scope, deal_id, deal.entries.length, { on: today, change }, today, tools.links);
  const load = async () => {
    const [history, plans] = await Promise.all([readWorkspace(db, scope, today), readPlans(db, scope)]);
    const deals = history.records.map(replay);
    const deal = deals.find((d) => d.id === deal_id);
    const plan = plans?.[deal_id];
    if (history.incomplete || !deal?.recovery || plan?.status !== "approved") return null;
    // A client paused anywhere in Stackivo is left alone here too.
    const paused =
      !!deal.clientId &&
      !!connectionHold(deal, await tools.links(scope.organization_id, [deal.clientId]));
    const twice = (await tools.invoices(scope.organization_id)).includes(payerKey(deal.name));
    return { deal, plan, restricted: paused || twice || payerContext(deals, deal).restricted };
  };
  /** Safe to repeat: the sender ignores an id it has already sent. */
  const deliver = async (mail: RunMail, deal: Deal) => {
    const ok = await tools.send({
      run: run!,
      key,
      id: mail.id,
      to: mail.to!,
      subject: `Payment for ${deal.name}`,
      text: mail.text,
      planned: !!mail.planned,
    });
    await save({
      mails: run!.mails.map((m) => (m.id === mail.id ? { ...m, state: ok ? "sent" : "failed" } : m)),
      // A failed email is tried again tomorrow, not every few minutes.
      ...(ok ? {} : { next_on: tomorrow }),
    });
    if (!ok) return false;
    const { plan, status, revision } = now!.plan;
    // The case and the plan keep their own notes. Neither may cause a second email.
    if (mail.move && plan.steps.some((s) => s.move === mail.move && s.state === "waiting"))
      await writePlan(db, scope, deal_id, revision, sentStep(plan, mail.move, today), status);
    await record({ type: "update", action: "sent", source: "Email from Collectant" }, deal).catch(
      () => {},
    );
    return true;
  };

  let now = await load();
  if (!now) return "on hold";

  for (const mail of run.mails.filter((m) => m.dir === "in" && !m.reading)) {
    const last = run.mails.findLast((m) => m.dir === "out")?.text ?? "";
    // A stranger can't move the case. The creator sees what they wrote and decides.
    const reading: Reading | null = known(run, mail.from)
      ? await tools.read(mail.text, last)
      : { kinds: ["question"], date: null, amount: null, contact: null, papers: [], by: "rules" };
    if (!reading) {
      if (daysBetween(mail.on, today) < 2) return "waiting to read a reply";
      await save({
        mails: run.mails.map((m) =>
          m.id === mail.id
            ? {
                ...m,
                reading: {
                  kinds: ["question"],
                  date: null,
                  amount: null,
                  contact: null,
                  papers: [],
                  by: "rules",
                },
              }
            : m,
        ),
      });
      continue;
    }
    for (const change of toRecord(reading, now.deal, today)) {
      await record(change, now.deal);
      now = (await load()) ?? now;
    }
    await save({ mails: run.mails.map((m) => (m.id === mail.id ? { ...m, reading } : m)) });
  }

  // A run that stopped before the email left finishes that first.
  const half = run.mails.find((m) => m.state === "sending");
  if (half) {
    const c = now.deal.recovery!;
    if (!now.restricted && c.contact === "authorized" && !c.policy.paused && remainingCash(c) > 0)
      return (await deliver(half, now.deal)) ? "sent" : "failed";
    // Something changed since it was written, so it isn't sent after all.
    await save({ mails: run.mails.map((m) => (m === half ? { ...m, state: "failed" } : m)) });
  }

  for (let turn = 0; turn < 4; turn++) {
    const { deal, plan, restricted } = now;
    const papers = [
      run.settings.papers,
      ...run.asks.flatMap((a) => (a.id === "papers" && a.answer ? [a.answer] : [])),
    ].filter(Boolean);
    const act = restricted
      ? ({ do: "wait", until: null } as const)
      : next({
          deal,
          plan: plan.plan,
          mails: run.mails.slice(run.settings.skip ?? 0).filter((m) => m.state !== "failed") as Mail[],
          asks: run.asks,
          set: {
            ...run.settings,
            papers: papers.length ? ["the invoice", "bank details"] : [],
          },
          today,
        });
    if (act.do === "wait") {
      await save({ next_on: act.until });
      return "waiting";
    }
    if (act.do === "ask") {
      await save({ asks: [...run.asks, { id: act.ask, on: today }] });
      await tools.tell(key, act.ask, deal);
      continue;
    }
    // Two failed emails in a row means the address is wrong. Trying again won't help.
    if (
      run.mails.slice(-2).filter((m) => m.state === "failed").length === 2 ||
      run.mails.length > MOST * 4
    ) {
      if (run.asks.some((a) => a.id === "over")) return "failed";
      await save({ asks: [...run.asks, { id: "over", on: today }], next_on: null });
      await tools.tell(key, "over", deal);
      return "failed";
    }
    const mail: RunMail = {
      id: `collectant:${deal_id}:${run.mails.length + 1}`,
      dir: "out",
      on: today,
      move: act.move,
      to: act.to.includes("@") ? act.to : run.settings.email,
      text: [act.message, ...(act.move === "send_papers" ? papers : [])].join("\n\n").slice(0, 4000),
      state: "sending",
      ...(act.planned ? { planned: true } : {}),
    };
    await save({ mails: [...run.mails, mail], next_on: today });
    return (await deliver(mail, deal)) ? "sent" : "failed";
  }
  return "waiting";
}
