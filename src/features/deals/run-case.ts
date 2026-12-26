import { daysBetween } from "../collections/ageing";
import {
  emptyHanded,
  fromBrand,
  MOST,
  next,
  sameOffice,
  sentStep,
  toRecord,
  type Act,
  type AskId,
  type Mail,
  type Situation,
} from "./autopilot";
import { covers, type Limit } from "./claim-check";
import { connectionHold, type LinkedClient } from "./connections";
import { mustNotSend } from "./guard";
import { remainingCash } from "../collections/collectant-workflow";
import { payerContext, payerKey, replay, type Deal } from "./model";
import { readPlans, writePlan } from "./plan-store";
import { freshText, type Reading } from "./reply-reading";
import { readWorkspace, writeDeal, type DealDb } from "./repository";
import { spoken } from "./voice";
import { firstUpdate, updateFor, type Update } from "./updates";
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
  /** Asks the creator one thing, with the client's own words when those are what it is about. */
  tell: (key: RunKey, ask: AskId, deal: Deal, words?: string) => Promise<void>;
  /** News for the creator. The id is the same if it is ever sent again. */
  update: (key: RunKey, id: string, news: Update, deal: Deal) => Promise<void>;
  /** Better words for a message, or null to send the plain ones. */
  write: (act: Extract<Act, { do: "send" }>, at: Situation) => Promise<string | null>;
  /** What the creator's other cases mean for this one. */
  limit: (run: Run, key: RunKey) => Promise<Limit | null>;
  links: (org: string, ids: string[]) => Promise<LinkedClient[]>;
  /** References on open Stackivo invoices, which have their own reminders. */
  invoices: (org: string) => Promise<string[]>;
};

/** Stands in for a reply whose words never arrived. It is never read as an answer. */
const WORDLESS = "(no text)";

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
    const text = freshText(mail.text) || WORDLESS;
    const entry: RunMail = { id: mail.id, dir: "in", on: today, from: mail.from, text };
    if (await writeRun(db, key, run, { mails: [...run.mails, entry], next_on: today })) return "saved";
  }
  return "failed";
}

const without = (text: string, papers: string[]) =>
  papers.reduce((t, p) => t.replace(p, "").trim(), text);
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

  const papers = () =>
    [
      run!.settings.papers,
      ...run!.asks.flatMap((a) =>
        a.id === "papers" && a.answer && !emptyHanded(a.answer) ? [a.answer] : [],
      ),
    ].filter(Boolean);
  /** The case as the decision and the last check both see it. */
  const situation = (deal: Deal, plan: Situation["plan"]): Situation => ({
    deal,
    plan,
    mails: run!.mails
      .slice(run!.settings.skip ?? 0)
      .filter((m) => m.state !== "failed")
      // Bank details went out with a message, but they aren't part of the conversation.
      .map((m) => ({ ...m, text: m.dir === "out" ? without(m.text, papers()) : m.text })) as Mail[],
    asks: run!.asks,
    set: { ...run!.settings, papers: papers().length ? ["the invoice", "bank details"] : [] },
    today,
  });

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

  /** Tells the creator what each new reply meant and what was done about it. */
  const inform = async (act: Act, deal: Deal) => {
    const fresh = run!.mails.filter((m) => m.dir === "in" && m.reading && !m.told);
    if (!fresh.length) return;
    for (const mail of fresh) {
      const news = updateFor(mail as Mail, act, deal, run!.settings as unknown as Situation["set"]);
      // Missing one update must never hold up the money.
      if (news) await tools.update(key, mail.id, news, deal).catch(() => {});
    }
    await save({ mails: run!.mails.map((m) => (fresh.includes(m) ? { ...m, told: true } : m)) });
  };

  let now = await load();
  if (!now) return "on hold";

  // A guess at a reply nobody can see could chase someone who has just paid, so the creator is asked.
  const round = run.mails.slice(run.settings.skip ?? 0);
  const blank = round.find((m) => m.dir === "in" && !m.reading && m.text === WORDLESS);
  if (blank) {
    const asked = run.asks.filter((a) => a.id === "wordless");
    const answer = asked.filter((a) => a.answer)[round.filter((m) => m.typed).length]?.answer;
    if (!answer) {
      if (!asked.some((a) => a.answer === undefined)) {
        await save({ asks: [...run.asks, { id: "wordless", on: today }], next_on: null });
        await tools.tell(key, "wordless", now.deal);
      }
      return "waiting for the words of a reply";
    }
    await save({
      mails: run.mails.map((m) => (m === blank ? { ...m, text: answer, typed: true } : m)),
    });
  }

  for (const mail of run.mails.filter((m) => m.dir === "in" && !m.reading && m.text !== WORDLESS)) {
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
    // What the brand says is about its own payment to the agency, so it never changes this balance.
    const changes = fromBrand(situation(now.deal, now.plan.plan).set, mail as Mail)
      ? []
      : toRecord(reading, now.deal, today);
    for (const change of changes) {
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
    const at = situation(deal, plan.plan);
    let act = restricted ? ({ do: "wait", until: null } as const) : next(at);
    // An approved step that would break a rule today is passed over, and our own words go instead.
    if (act.do === "send" && act.planned && mustNotSend(act, at).length) {
      at.plan = { ...at.plan, steps: at.plan.steps.filter((s) => s.state === "sent") };
      act = next(at);
    }
    if (act.do === "send" && mustNotSend(act, at).length)
      act = run.asks.some((a) => a.id === "held")
        ? { do: "wait", until: null }
        : { do: "ask", ask: "held" };
    if (act.do === "send") {
      // The claim is checked again every time, so changing the address or amount later stops it.
      const limit = covers(run.checked, deal, run.settings) ? await tools.limit(run, key) : "proof";
      if (limit === "queue") act = { do: "wait", until: tomorrow };
      else if (limit) act = { do: "ask", ask: limit === "proof" ? "proof" : "limit" };
      if (act.do === "ask" && run.asks.some((a) => a.id === (act as { ask: AskId }).ask))
        act = { do: "wait", until: null };
    }
    if (act.do === "wait") {
      await inform(act, deal);
      await save({ next_on: act.until });
      return "waiting";
    }
    if (act.do === "ask") {
      await save({ asks: [...run.asks, { id: act.ask, on: today }] });
      await inform(act, deal);
      const heard = run.mails.findLast((m) => m.dir === "in")?.text;
      const about = !["arrived", "call", "over", "held", "proof", "limit", "unsafe"].includes(act.ask);
      await tools.tell(key, act.ask, deal, about ? heard : undefined);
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
    // Words the creator wrote stay exactly as they are.
    const own =
      act.planned ||
      run.asks.some((a) => a.answer && act.do === "send" && act.message.includes(a.answer));
    // The AI's words, then the hand-written ones, then the plain draft. Each has to pass the rules.
    // A thank-you is always hand-written, because there is nothing in it to improve.
    const better = own
      ? null
      : ((act.note || act.exact ? null : await tools.write(act, at).catch(() => null)) ??
        spoken(act, at));
    const message =
      better && !mustNotSend({ ...act, message: better }, at).length ? better : act.message;
    const mail: RunMail = {
      id: `collectant:${deal_id}:${run.mails.length + 1}`,
      dir: "out",
      on: today,
      move: act.move,
      to: act.to.includes("@") ? act.to : run.settings.email,
      text: [message, ...(act.move === "send_papers" ? papers() : [])].join("\n\n").slice(0, 4000),
      state: "sending",
      ...(message === act.message ? {} : { draft: act.message }),
      ...(act.planned ? { planned: true } : {}),
      ...(act.note ? { note: true } : {}),
    };
    const first = !at.mails.some((m) => m.dir === "out");
    await save({ mails: [...run.mails, mail], next_on: today });
    if (!(await deliver(mail, deal))) return "failed";
    if (first) await tools.update(key, mail.id, firstUpdate(deal, mail.to!), deal).catch(() => {});
    await inform(act, deal);
    return "sent";
  }
  return "waiting";
}
