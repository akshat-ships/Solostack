import {
  answerSchema,
  checkInstructions,
  claimsSchema,
  faults,
  fixedPlan,
  planFacts,
  planInstructions,
  settle,
  type Plan,
  type Step,
} from "./case-plan";
import type { Deal } from "./model";

/** Sends one request and gives back the JSON answer, or null if it failed. */
type Ask = (system: string, user: string) => Promise<unknown | null>;

/**
 * Plans one case. A second read looks for claims the case doesn't support, and what it finds is
 * rewritten once. A message that is still wrong is left out, never shown as fine.
 */
export async function makePlan(
  ask: Ask,
  deal: Deal,
  today: string,
  chat: string,
  sent: Step[],
): Promise<Plan> {
  const facts = planFacts(deal, today, chat, sent);
  const write = async (extra = "") => {
    const read = answerSchema.safeParse(await ask(planInstructions, facts + extra));
    return read.success ? settle(read.data, deal, today, sent) : null;
  };
  /** What is wrong with each waiting step, or null if the second read gave no answer. */
  const review = async (plan: Plan) => {
    const mine = plan.steps.filter((s) => s.state === "waiting");
    const read = claimsSchema.safeParse(
      await ask(
        checkInstructions,
        `${facts}\n\nMessages to check:\n${mine.map((s, i) => `${i + 1}. (${s.move}, to ${s.to}) ${s.message}`).join("\n")}`,
      ),
    );
    return {
      checked: read.success,
      wrong: mine.map((s, i) => [
        ...faults(s.message, s.move, facts),
        ...(read.data?.made_up ?? []).filter((m) => m.step === i + 1).map((m) => m.what),
      ]),
      mine,
    };
  };

  let plan = await write();
  if (!plan) return fixedPlan(deal, today, sent);
  let seen = await review(plan);
  if (seen.wrong.some((w) => w.length)) {
    const again = await write(
      `\n\nYour draft plan:\n${seen.mine
        .map(
          (s, i) =>
            `${i + 1}. ${s.move}: ${s.message}${seen.wrong[i].length ? `\n   Wrong: ${seen.wrong[i].join("; ")}` : ""}`,
        )
        .join("\n")}\nKeep the same steps and write the plan again without what is wrong.`,
    );
    if (again) {
      plan = again;
      seen = await review(plan);
    }
    const bad = new Set(seen.mine.filter((_, i) => seen.wrong[i].length));
    plan = { ...plan, steps: plan.steps.filter((s) => !bad.has(s)) };
    if (plan.steps.filter((s) => s.state === "waiting").length < 2) return fixedPlan(deal, today, sent);
  }
  return { ...plan, checked: seen.checked };
}
