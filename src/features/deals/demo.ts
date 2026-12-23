import { initial } from "../../app/deal-preview/sample";
import { replay, money, type Entry } from "./model";
import { progress } from "./recovery";

// Every step replays the same fictional journal as the private case desk.
// Only the precomputed display values are exposed to the public walkthrough.
export function demoSteps() {
  const base = initial.find((record) => record.id === "winter")!;
  const journal: Entry[] = [
    ...base.entries,
    {
      on: "2026-12-17",
      change: {
        type: "update",
        action: "promise",
        amount: 1500000,
        date: "2026-12-18",
        source: "Finance team reply",
      },
    },
    {
      on: "2026-12-19",
      change: { type: "update", action: "receipt", amount: 1500000, source: "Statement credit 042" },
    },
  ];
  return [
    {
      end: 2,
      day: "13 Dec",
      title: "The work is live. Payment is late.",
      note: "The agency agreed to ₹35,000 for two reels. You confirmed the finance contact using the campaign email. Approval is still pending.",
      action: "Record a ₹20,000 credit",
    },
    {
      end: 3,
      day: "16 Dec",
      title: "Part of the fee arrived.",
      note: "Your bank shows a ₹20,000 credit. Collectant keeps the remaining amount open so you can ask for a date for the balance.",
      action: "Log a promise for Friday",
    },
    {
      end: 4,
      day: "17 Dec",
      title: "The agency promises Friday.",
      note: "The finance team says the rest will arrive on 18 December. Check your bank on Friday. A promise leaves the balance unchanged.",
      action: "Check after Friday",
    },
    {
      end: 4,
      day: "19 Dec",
      title: "The promised date passed.",
      note: "Check your bank before following up. If the money is missing, ask for a transfer reference. In this example the second credit has just arrived.",
      action: "Confirm the final ₹15,000",
    },
    {
      end: 5,
      day: "19 Dec",
      title: "You confirmed the full fee.",
      note: "The two credits cover the agreed amount. The case is settled, and you have a record of the delay for your next negotiation.",
      action: "Restart example",
    },
  ].map(({ end, ...copy }) => {
    const d = replay({ id: base.id, entries: journal.slice(0, end) });
    const balance = progress(d)!;
    return {
      ...copy,
      payer: d.payer,
      project: d.name,
      received: money(balance.received),
      open: money(balance.open),
      percent: balance.percent,
    };
  });
}
