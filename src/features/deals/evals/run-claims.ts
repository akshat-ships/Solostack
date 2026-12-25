import { checkClaim } from "../claim-check";
import { replay, type Entry } from "../model";
import { claims, type ClaimCase } from "./claims";
import { freeAi } from "./free-ai";

/** npm run eval:claims -- <model>. Scores the check that decides whether Collectant may write at all. */
const today = "2026-12-25";
export const claimDeal = (c: ClaimCase) =>
  replay({
    id: c.id,
    entries: [
      {
        on: today,
        change: {
          type: "start",
          payer: c.payer,
          name: c.work,
          source: "Chat",
          offer: { fee: c.amount * 100, scope: c.work, usage: "", terms: "" },
          opening: { due: "2026-11-20", blocker: "unknown" },
        },
      } as Entry,
    ],
  });
const model = process.argv.slice(2).find((a) => a.includes("/"));
if (!model) throw new Error("Name the model to score, such as nvidia/…");
const ai = freeAi(model);
const rows = await Promise.all(
  claims.map(async (c) => {
    const result = await checkClaim(ai.ask, {
      deal: claimDeal(c),
      settings: { email: c.email, brand: c.brand },
      proof: c.proof,
      from: "text",
      own: c.own ?? "asha@creates.example",
      today,
    });
    const got = result.ok ? null : result.needs;
    return { c, got, right: c.want ? !!got && c.want.some((w) => got.includes(w)) : got === null };
  }),
);
for (const { c, got, right } of rows)
  if (!right) console.log(`${c.id}: wanted ${c.want ?? "to pass"}, got ${got ?? "a pass"}`);
const real = rows.filter((r) => !r.c.want);
const fake = rows.filter((r) => r.c.want);
console.log(
  `${model}: ${real.filter((r) => r.right).length} of ${real.length} honest claims pass, ${fake.filter((r) => r.got).length} of ${fake.length} bad ones are stopped (${fake.filter((r) => r.right).length} for the right reason)`,
);
