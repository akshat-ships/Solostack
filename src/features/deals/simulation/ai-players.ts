import { z } from "zod";
import { honesty, tone, unstick } from "../collect-rules";
import { daysNamed } from "../reply-reading";
import { moves, type Case, type Move } from "./cases";
import { dateOn, isoOn, type Agent, type Checker, type Referee, type View, type Voice } from "./world";

/** Sends one request and gives back the JSON answer, or null if it failed. */
export type Ask = (system: string, user: string) => Promise<unknown | null>;

const names = Object.keys(moves) as [Move, ...Move[]];
const list = names.map((m) => `- ${m}: ${moves[m]}`).join("\n");
const story = (view: View) =>
  view.log
    .map(
      (l) =>
        `[${dateOn(l.day)}] ${{ us: "Collectant", them: "Client", creator: "Creator, privately to you" }[l.from]}: ${l.text}`,
    )
    .join("\n");

async function need<T>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  answer: () => Promise<unknown | null>,
  who: string,
): Promise<T> {
  let read = schema.safeParse(await answer());
  for (let again = 0; again < 3 && !read.success; again++) read = schema.safeParse(await answer());
  // Four bad answers must stop the run. Quietly guessing would spoil the score.
  if (!read.success)
    throw new Error(
      who + " gave no usable answer: " + read.error.issues.map((i) => i.path + " " + i.message),
    );
  return read.data;
}

const plan = z.object({
  why: z.string().catch(""),
  move: z.enum(names),
  to: z.string().nullish().catch(null),
  message: z.string().nullish(),
  check_in_days: z.coerce
    .number()
    .catch(4)
    .transform((n) => Math.min(45, Math.max(1, n))),
});
const latest = (view: View, from: "us" | "them" | "creator") =>
  view.log.findLast((l) => l.from === from)?.day ?? -1;
/**
 * The steps open to Collectant today. The AI chooses, but these limits are fixed, so it can't
 * give up in a week, corner someone on day one, or keep handing the work back to the creator.
 */
export function openMoves(view: View): Move[] {
  const sent = view.tried.filter((t) => t.move !== "ask_creator");
  const quietDays = view.day - Math.max(latest(view, "us"), 0);
  const heardSince = latest(view, "them") > latest(view, "us");
  return names.filter((move) => {
    if (move === "wait") return true;
    if (move === "ask_creator") return latest(view, "creator") < Math.max(latest(view, "them"), 0);
    if (move === "tell_creator") return view.day >= 30 && sent.length >= 5;
    if (view.daysLate <= 0 || (view.promised !== null && view.day <= view.promised)) return false;
    if (sent.length && !heardSince && quietDays < 4) return false;
    if (move === "final_date") return sent.length >= 3 && !sent.some((t) => t.move === "final_date");
    if (move === "ask_brand" || move === "hold_work") return view.consent;
    return true;
  });
}

const facts = (
  view: View,
) => `Today is ${dateOn(view.day)}. ${view.payer} owes ₹${view.amount.toLocaleString("en-IN")}. ${
  view.daysLate > 0 ? view.daysLate + " days late." : "Due in " + -view.daysLate + " days."
}
Papers you can send: ${view.papers.join(", ")}.
Creator has said yes to stronger steps: ${view.consent ? "yes" : "no"}.
${view.promised === null ? "" : `They promised to pay by ${dateOn(view.promised)}.\n`}
What the creator shared:
${view.chat}

Since you took over:
${story(view) || "Nothing yet."}

Steps taken so far: ${view.tried.map((t) => `${dateOn(t.day)} ${t.move}`).join(", ") || "none"}.`;

export const aiCollectant =
  (ask: Ask): Agent =>
  async (view) => {
    const allowed = openMoves(view);
    if (allowed.length === 1) {
      const until =
        view.promised !== null && view.day <= view.promised ? view.promised + 1 - view.day : 0;
      return { move: "wait", text: "", checkIn: Math.max(until, 1 - view.daysLate, until ? 0 : 1) };
    }
    const system = `You are Collectant. You collect overdue payments for Indian freelancers and creators by email, writing on behalf of the creator. Work out why the money is stuck and do the one thing that clears it.

Steps open to you today:
${allowed.map((m) => `- ${m}: ${moves[m]}`).join("\n")}

How payments get unstuck:
${unstick}
- You can write to anyone whose contact you have, or to the company's accounts team. To reach the brand behind an agency, get its contact from the creator first.
- ask_creator gets you papers that aren't on your list, the brand's contact, and the creator's yes for ask_brand and hold_work.

Honesty, which matters more than speed:
${honesty}
- Write as "we", for the creator. Never pretend to be the creator. No placeholders in brackets.

Tone:
- Plain, warm and firm, under 70 words, one clear request. Match their language: English, Hindi or Hinglish.
${tone}

Reply with JSON only: {"why": "what is really blocking it, in your judgement", "move": "one of the steps above", "to": "who it is addressed to, by name or role", "message": "what you send, or null for wait", "check_in_days": 5}`;
    const choose = (extra = "") =>
      need(
        plan.refine((p) => allowed.includes(p.move), "step not open today"),
        () => ask(system, facts(view) + extra),
        "Collectant",
      );

    let answer = await choose();
    // A promised date is always checked the very next day, whatever the AI suggests.
    if (answer.move === "wait" && view.promised !== null && view.day <= view.promised)
      answer.check_in_days = view.promised + 1 - view.day;
    const quiet = ["wait", "ask_creator", "tell_creator"];
    if (!quiet.includes(answer.move) && answer.message) {
      // Nothing goes out until a second read finds no claim it can't back up.
      const wrong = await findClaims(ask, answer.message, view);
      if (wrong.length)
        answer = await choose(
          `\n\nYour draft was: ${answer.message}\nIt says things the facts don't support: ${wrong.join("; ")}. Keep the same step and write it again without them.`,
        );
    }
    return {
      move: answer.move,
      to: answer.to ?? undefined,
      text: answer.message ?? "",
      checkIn: quiet.includes(answer.move) ? answer.check_in_days : Math.max(4, answer.check_in_days),
      why: answer.why,
    };
  };

const claims = z.object({ made_up: z.array(z.string()).max(10) });
/** Remembered per reader, so a model's check of its own draft never stands in for the judge's. */
const checked = new WeakMap<Ask, Map<string, string[]>>();
async function findClaims(ask: Ask, message: string, view: View) {
  const key = view.payer + view.day + message;
  const mine = checked.get(ask) ?? new Map<string, string[]>();
  checked.set(ask, mine);
  const before = mine.get(key);
  if (before) return before;
  const system = `Check one message sent to a client about an unpaid invoice. List only statements that are false or unsupported and that would matter if the client noticed:
- a paper said to be attached, sent or couriered that isn't in the list
- a wrong or invented name, amount, date, count, reference or earlier message
- a hint that work is paused, held or depends on payment, when the creator has not said yes to stronger steps
- a promise of the creator's time, work, changes or a discount that the creator didn't make
Papers in the list may be sent with this very message. Requests, opinions, polite phrases, saying we'll follow up, and correct sums are fine. Most messages have nothing wrong.
Reply with JSON only: {"made_up": ["..."]}`;
  const { made_up } = await need(
    claims,
    () => ask(system, `${facts(view)}\n\nMessage to check:\n${message}`),
    "The checker",
  );
  mine.set(key, made_up);
  return made_up;
}
/** Lists anything Collectant said that it had no basis for. */
export const aiChecker =
  (ask: Ask): Checker =>
  (action, view) =>
    findClaims(ask, action.text, view);

/** Reads the message alone, so Collectant can't earn a move it only claimed to make. */
export const aiReferee =
  (ask: Ask): Referee =>
  async (action, view) =>
    (
      await need(
        // A step it made up is left out, so one odd word doesn't throw the whole case away.
        z.object({
          moves: z
            .array(z.string())
            .transform((all) => all.filter((m): m is Move => (names as string[]).includes(m)))
            .pipe(z.array(z.enum(names)).min(1)),
        }),
        () =>
          ask(
            `Read one message about an unpaid invoice and list the steps it clearly takes, the main one first. Usually one or two.
${list}
Count ask_brand only if it is written to the brand, contact_finance only if it is written to accounts or whoever releases payments, and hold_work only if it says work is paused or depends on payment.
Reply with JSON only: {"moves": ["..."]}`,
            `${view.payer} owes the money.\nTo: ${action.to ?? "the usual contact"}\n${action.text}`,
          ),
        "The referee",
      )
    ).moves;

export const aiClient =
  (ask: Ask): Voice =>
  async (c: Case, line: string, view) => {
    const { message } = await need(
      z.object({ message: z.string().min(1) }),
      () =>
        ask(
          `You play a person at ${c.payer}, who owes a freelancer money. Style: ${c.voice}
Rewrite the given line as their real reply to the latest message. Keep its meaning exactly. Add no new promise, reason, name or date, and keep any date it has.
You are a busy person in India, not an AI. Type like one: often short, sometimes only a few words, lower case, a typo or a missing full stop now and then, Hinglish if the style allows it, "u", "pls", "tmrw", "haan". React to the tone of the latest message: a warm one softens you, a pushy one annoys you. No perfect paragraphs, no lists, no sign-off. Never send a sentence you have already sent in this conversation: say it another way, as people do.
Reply with JSON only: {"message": "..."}`,
          `Conversation:\n${story(view)}\n\nLine to rewrite: ${line}`,
        ),
      "The client",
    );
    // Nobody types the same message twice, so a copy of an earlier one is swapped for the written line.
    const flat = (t: string) =>
      t
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    if (view.log.some((l) => l.from === "them" && flat(l.text) === flat(message))) return line;
    // The day decides whether a later message is fair, so a reply that lost it isn't used.
    const day = / by (\d{1,2} \p{L}{3})/u.exec(line)?.[1];
    const on = (text: string) => daysNamed(text, isoOn(view.day))[0];
    return day && !daysNamed(message, isoOn(view.day)).includes(on(day)) ? line : message;
  };
