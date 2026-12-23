import { initial, on } from "@/app/deal-preview/sample";
import { money, replay } from "@/features/deals/model";
import { workQueue, progress } from "@/features/deals/recovery";
import { RecoveryWindow } from "./recovery-window";

// Only fictional records from the bundled rehearsal. Never load a visitor's ledger here.
export function RecoverySample() {
  const rows = workQueue(initial.map(replay), on);
  const cases = [
    {
      id: "winter",
      status: "Part-paid",
      detail: "The first credit arrived. Find out who can approve the remaining fee.",
      message:
        "Thanks for the ₹20,000 payment for Winter launch. Who’s handling approval for the remaining ₹15,000, and when should I expect it?",
    },
    {
      id: "studio",
      status: "Transfer reported",
      detail:
        "The studio sent a transfer screenshot. Check the credit in your bank before following up.",
      message:
        "Match the amount and reference against your bank statement. Record only the credit you can confirm.",
    },
    {
      id: "refusal",
      status: "Refused",
      detail:
        "The client declined the full fee. Keep it open and check the reason against the agreed scope.",
      message:
        "Gather the launch brief, the message confirming the fee and the delivery record. Check which part the client is challenging.",
    },
  ].map(({ id, ...info }) => {
    const row = rows.find((r) => r.d.id === id)!;
    const amounts = progress(row.d)!;
    return {
      ...info,
      name: row.d.name,
      payer: row.d.payer,
      amount: money(amounts.opening),
      remaining: money(row.open),
      received: money(amounts.received),
      ratio: amounts.received / amounts.opening,
      overdue: row.overdue,
      title: row.title,
    };
  });
  return <RecoveryWindow cases={cases} />;
}
