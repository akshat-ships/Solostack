import { workQueue } from "../deals/recovery";
import { caseBoard } from "../deals/story";
import { overviewData } from "../deals/overview-data";
import { money } from "../deals/model";
import { dealHash } from "../deals/navigation";
import type { DeskMode } from "../deals/sections";

const days = (from: string, count: number) =>
  new Date(Date.parse(from + "T00:00:00Z") + count * 86400000).toISOString().slice(0, 10);

export const dealHref = (mode: DeskMode, id: string) => "/dashboard/" + mode + dealHash(id);

/** The part of the case list Home shows, as plain values. */
export function homeCases(rows: ReturnType<typeof workQueue>, today: string, incomplete = false) {
  const board = caseBoard(rows, today);
  const data = overviewData(rows);
  const terms = rows.filter((r) => r.queue === "Terms");
  const nextWeek = days(today, 7);
  const thisMonth = board.cases
    .flatMap((r) => r.d.recovery!.receipts)
    .filter((receipt) => receipt.on.slice(0, 7) === today.slice(0, 7))
    .reduce((sum, receipt) => sum + receipt.amountMinor, 0);
  const offer = (r: (typeof rows)[number]) => ({
    id: r.d.id,
    payer: r.d.payer,
    name: r.d.name,
    title: r.title,
    amount: money(r.d.draft?.offer.fee ?? r.d.offer.fee),
  });
  return {
    incomplete,
    tracked: board.cases.length,
    open: data.open.length,
    total: data.total,
    totals: board.totals,
    thisMonth,
    paidCases: data.settled,
    move: board.move.map((r) => ({
      id: r.d.id,
      payer: r.d.payer,
      name: r.d.name,
      line: r.story.line,
      cta: r.story.cta ?? "Open",
      amount: money(r.open),
    })),
    scheduled: board.working.length,
    waiting: board.waiting.map((r) => r.d.payer),
    offers: terms.filter((r) => !r.d.draft).map(offer),
    revisions: terms.filter((r) => r.d.draft).map(offer),
    week: data.upcoming
      .filter((r) => r.review! <= nextWeek)
      .sort((a, b) => a.review!.localeCompare(b.review!))
      .map((r) => ({ id: r.d.id, on: r.review!, payer: r.d.payer, title: r.title })),
  };
}
export type HomeCases = ReturnType<typeof homeCases>;
