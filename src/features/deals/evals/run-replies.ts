import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readReply } from "../reply-reading";
import { freeAi } from "./free-ai";
import { fresh, harder, practice, RECEIVED, sealed, street, unseen } from "./replies";
import { scoreReplies } from "./score";

/** npm run eval:replies -- [model] [--street|--unseen|--sealed|--fresh]. Without a model, scores the fixed rules. */
const model = process.argv.slice(2).find((a) => a.includes("/"));
const has = (flag: string) => process.argv.includes(flag);
const list = has("--fresh")
  ? fresh
  : has("--sealed")
    ? sealed
    : has("--unseen")
      ? unseen
      : has("--street")
        ? street
        : [...practice, ...harder, ...street];
const ai = model ? freeAi(model) : null;
// With --keep=file the AI's raw answers are saved, so a change to the rules can be scored again
// without asking the AI the same thing twice.
const keep = process.argv.find((a) => a.startsWith("--keep="))?.slice(7);
const kept: Record<string, unknown> =
  keep && existsSync(keep) ? JSON.parse(readFileSync(keep, "utf8")) : {};
const ask = async (system: string, user: string) => {
  if (user in kept) return kept[user];
  const answer = await ai!.ask(system, user);
  if (keep && answer) {
    kept[user] = answer;
    writeFileSync(keep, JSON.stringify(kept));
  }
  return answer;
};
const { graded, right, damage } = await scoreReplies(
  list,
  ai ? (text) => readReply(ask, text, RECEIVED) : undefined,
);
for (const { c, read, wrong, damage: bad } of graded)
  if ((wrong.length || bad.length) && list !== sealed && list !== fresh)
    console.log(
      JSON.stringify(c.text.slice(0, 90)),
      read.by,
      [...wrong, ...bad.map((b) => "DANGEROUS: " + b)].join("; "),
    );
const unread = ai ? graded.filter((g) => g.read.by === "rules" && g.read.kinds[0] !== "away").length : 0;
console.log(
  `${model ?? "Fixed rules"}: ${Math.round(right * 100)}% of ${list.length} right, ${damage} dangerous${unread ? `, ${unread} not answered by the AI` : ""}`,
);
