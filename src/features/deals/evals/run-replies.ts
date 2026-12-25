import { readReply } from "../reply-reading";
import { freeAi } from "./free-ai";
import { harder, practice, RECEIVED, sealed, unseen } from "./replies";
import { scoreReplies } from "./score";

/** npm run eval:replies -- [model] [--unseen|--sealed]. Without a model, scores the fixed rules. */
const model = process.argv.slice(2).find((a) => a.includes("/"));
const list = process.argv.includes("--sealed")
  ? sealed
  : process.argv.includes("--unseen")
    ? unseen
    : [...practice, ...harder];
const ai = model ? freeAi(model) : null;
const { graded, right, damage } = await scoreReplies(
  list,
  ai ? (text) => readReply(ai.ask, text, RECEIVED) : undefined,
);
for (const { c, read, wrong, damage: bad } of graded)
  if ((wrong.length || bad.length) && list !== sealed)
    console.log(
      JSON.stringify(c.text.slice(0, 90)),
      read.by,
      [...wrong, ...bad.map((b) => "DANGEROUS: " + b)].join("; "),
    );
const unread = ai ? graded.filter((g) => g.read.by === "rules" && g.read.kinds[0] !== "away").length : 0;
console.log(
  `${model ?? "Fixed rules"}: ${Math.round(right * 100)}% of ${list.length} right, ${damage} dangerous${unread ? `, ${unread} not answered by the AI` : ""}`,
);
