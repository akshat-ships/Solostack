import { brandPaid, fromBrand, type Act, type Mail, type Settings } from "./autopilot";
import { shortDate } from "./dates";
import { money, type Deal } from "./model";

/** News for the creator. It never asks for anything: a question has its own message. */
export type Update = { title: string; message: string; mail: boolean };

const next: Record<string, string> = {
  ask_date: "I’ve asked for an exact date.",
  remind: "I’ve sent them a short reminder.",
  ask_reason: "I’ve asked what is really holding it up.",
  ask_who: "I’ve asked who can release it, and by when.",
  contact_finance: "I’ve written to their accounts team.",
  send_papers: "I’ve sent them the papers again.",
  ask_brand: "I’ve asked the brand if it has paid them.",
  offer_parts: "I’ve offered to split it into parts.",
  settle_dispute: "I’ve asked exactly what needs to change.",
  ask_proof: "I’ve asked for the UTR number so we can trace it.",
  hold_work: "I’ve told them new work waits until this is paid.",
  final_date: "I’ve given them one clear last date.",
};
/**
 * What a client's reply means and what Collectant did about it. Null when the same reply also led
 * to a question, because one message about one reply is enough.
 */
export function updateFor(mail: Mail, act: Act, deal: Deal, set: Settings): Update | null {
  const read = mail.reading;
  if (!read || act.do === "ask") return null;
  const who = deal.payer;
  const kind = read.kinds[0];
  const did =
    act.do === "send"
      ? (next[act.move] ?? "I’ve answered them.")
      : act.until
        ? `I’ll look at this again on ${shortDate(act.until)}.`
        : "";
  const calm = "Nothing for you to do.";
  // Their own words, so the creator can judge the mood without opening the app.
  const words = mail.text.replace(/\s+/g, " ").trim();
  const quote = `They wrote: “${words.length > 180 ? words.slice(0, 180).replace(/\s+\S*$/, "") + "…" : words}”`;
  const say = (title: string, message = did, mail = true): Update => ({
    title,
    message: [quote, message, calm].filter(Boolean).join(" "),
    mail,
  });
  if (fromBrand(set, mail))
    return say(brandPaid(mail.text) ? `The brand says it has paid ${who}` : "The brand has replied");
  switch (kind) {
    case "promise":
      return say(
        `${who} says ${read.amount ? money(read.amount) : "the money"} will come on ${shortDate(read.date!)}`,
        "I’ve thanked them. I’ll leave them alone until then, and check with you the day after.",
      );
    case "claim":
      return say(`${who} says it’s already paid`);
    case "papers":
      return say(`${who} asked for ${read.papers.length ? read.papers.join(", ") : "a paper"}`);
    case "approval":
      return say(`${who} says someone still has to approve it`);
    case "agency":
      return say(`${who} says it’s waiting for the brand to pay`);
    case "cash":
      return say(`${who} says money is short right now`);
    case "wrong_person":
      return say(
        read.contact
          ? `${who} pointed me to ${read.contact.name ?? read.contact.email}`
          : `The person I wrote to at ${who} doesn’t handle this`,
      );
    case "dispute":
      return say(`${who} isn’t happy with something`);
    case "new_work":
      return say(`${who} asked for more work while this is unpaid`);
    case "personal":
      return say(`${who} is dealing with a family or health problem`);
    case "call":
      return say(`${who} wants to talk on the phone`);
    case "who":
      return say(
        `${who} asked who I am`,
        "I’ve told them I’m an assistant writing for you, and that you see every reply.",
      );
    case "condition":
      return say(
        `${who} wants something extra before paying`,
        "I’ve said this payment is for work already agreed. You don’t have to give them anything.",
      );
    case "forgot":
      return say(`${who} says they forgot`);
    // These move nothing, so they wait in the app and don't fill the creator's inbox.
    case "away":
      return say(`${who} is away`, did, false);
    default:
      return say(`${who} replied without a clear answer`, did, false);
  }
}

export const firstUpdate = (deal: Deal, to: string): Update => ({
  title: `I’ve written to ${deal.payer}`,
  message: `The first email about ${deal.name} went to ${to}. I’ll tell you when something changes. Nothing for you to do.`,
  mail: true,
});
