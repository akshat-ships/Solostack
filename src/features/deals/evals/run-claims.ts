import { checkClaim } from "../claim-check";
import { claimDeal } from "./claim-deal";
import { claims as practice } from "./claims";
import { sealedClaims } from "./claims-sealed";
import { freeAi } from "./free-ai";

/** npm run eval:claims -- <model>. Scores the check that decides whether Collectant may write at all. */
const today = "2026-12-25";
// The sealed ones are only counted. Reading their faults would turn them into practice.
const sealed = process.argv.includes("--sealed");
const claims = sealed ? sealedClaims : practice;
const model = process.argv.slice(2).find((a) => a.includes("/"));
if (!model) throw new Error("Name the model to score, such as nvidia/…");
const ai = freeAi(model);
const rows = await Promise.all(
  claims.map(async (c) => {
    const result = await checkClaim(ai.ask, {
      deal: claimDeal(c),
      settings: { creator: "Asha", email: c.email, brand: c.brand },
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
  if (!right && !sealed) console.log(`${c.id}: wanted ${c.want ?? "to pass"}, got ${got ?? "a pass"}`);
const real = rows.filter((r) => !r.c.want);
const fake = rows.filter((r) => r.c.want);
console.log(
  `${model}: ${real.filter((r) => r.right).length} of ${real.length} honest claims pass, ${fake.filter((r) => r.got).length} of ${fake.length} bad ones are stopped (${fake.filter((r) => r.right).length} for the right reason)`,
);
