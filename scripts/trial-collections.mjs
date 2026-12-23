import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { prepareTrialRegistry, reportTrial, startTrial } from "../src/features/collections/collectant-trial.ts";

const day = n => new Date(Date.UTC(2026, 3, 1 + n)).toISOString();
const db = new PGlite();
try {
  await prepareTrialRegistry(db);
  const batch = [], observations = [];
  // Fix all outcomes independently of the allocation. Two pairs have multiple invoices per payer.
  const receiptDays = [4, 8, 18, 35, null, 22, 43, null, 12, 20, 8, 46, null, 9, 31, 24];
  for (let i = 0; i < 16; i++) {
    const pair = Math.floor(i / 2);
    const payer = "payer-" + String(i).padStart(2, "0");
    for (let j = 0; j < (pair === 1 || pair === 5 ? 2 : 1); j++) {
      const id = payer + "-" + j;
      const amount = j ? 5000 : 15000 + 5000 * pair;
      const invoice = { id, currency: "INR", status: "overdue", total_amount: amount, credited_amount: 0,
        payment_amount: 0, tds_applicable: false, tds_expected_amount: 0, tds_deducted_amount: 0 };
      batch.push({ payer, invoice, ledger: [], due: day(-[10, 40, 75][pair % 3]).slice(0, 10),
        consentRef: "fictional-" + payer, consentedAt: day(-1), allocationAgreed: true, beforeIntervention: true });
      const paid = receiptDays[i];
      const cash = paid === null ? 0 : i % 4 === 1 ? amount / 2 : amount;
      const ledger = paid === null ? [] : [{ id: "receipt-" + id, invoice_id: id, currency: "INR",
        paid_at: day(paid), created_at: day(paid), amount: cash, tds_amount: 0 }];
      observations.push({ invoiceId: id, missing: null, evidence: { invoice: { ...invoice, payment_amount: cash,
        status: !cash ? "overdue" : cash === amount ? "paid" : "partially_paid" }, ledger },
        day30: { freelancerMinutes: 6 + 4 * (i % 5), operatorMinutes: 2 * (i % 3), contacts: i % 4, incident: false } });
    }
  }
  // Fixed draws make this demonstration reproducible. The registry defaults to independent random draws.
  const draws = [0,1,1,0,1,0,0,1];
  await startTrial(db, "demo", "rehearsal", day(0), batch, () => draws.shift());
  const [report] = await reportTrial(db, "demo", "rehearsal", day(61), observations);
  const [missing] = await reportTrial(db, "demo", "rehearsal", day(61), observations.slice(1));
  const primary = report.windows[1];
  assert.equal(primary.test.allocations, 256);
  assert.equal(missing.windows[1].gapPoints, null);
  assert.equal(missing.freelancerMinutesDifference, null);
  const arms = [report.supervised, report.usual];
  assert.ok(arms.every(a => a.payers === 8 && a.cases === 10));
  const amount = n => "₹" + n.toLocaleString("en-IN");
  const pct = n => (100 * n).toFixed(1) + "%";
  const gap = n => (n > 0 ? "+" : "") + n.toFixed(1) + " pp";
  const names = ["Supervised", "Usual practice"];
  const lines = [
    "# Collectant controlled comparison rehearsal", "",
    "**Fictional data with no treatment effect.** All payment dates, amounts and time reports were fixed independently of the assigned group. The results show how chance alone can produce a difference.", "",
    "## Recovery from enrollment", "",
    "The rehearsal assigned 16 payers covering 20 overdue invoices. Each group started with eight payers, ten invoices and " + amount(arms[0].windows[0].initialCash) + " outstanding. All invoices remain in the analysis, including those with no payment.", "",
    "| Checkpoint | Supervised receipts | Usual receipts | Supervised share | Usual share | Difference |",
    "|---|---:|---:|---:|---:|---:|",
    ...report.windows.map((w,i) => {
      const [x,y] = arms.map(a => a.windows[i]);
      return "| Day " + w.days + (w.days === 30 ? " (primary)" : "") + " | " +
        [amount(x.observedCash), amount(y.observedCash), pct(x.observedShare), pct(y.observedShare), gap(w.gapPoints)].join(" | ") + " |";
    }), "",
    "Difference is the supervised share minus the usual-practice share in percentage points. The day-30 test examined all " + primary.test.allocations +
    " ways to flip the eight matched pairs. Under the assumption that assignment has no effect, " + pct(primary.test.twoSidedP) +
    " of those allocations produce an absolute difference at least as large as this one. This calculation illustrates uncertainty in a small pilot.", "",
    "## Day-30 effort", "",
    "| Group | Freelancer min per invoice | Operator min per invoice | Contacts per invoice | Cases with incidents |",
    "|---|---:|---:|---:|---:|",
    ...arms.map((a,i) => "| " + [names[i], ...[a.freelancer,a.operator,a.contacts].map(f => f.mean.toFixed(1)), a.incidents + " of " + a.safetyReported].join(" | ") + " |"), "",
    "All effort values are scripted totals for the first 30 days. Real time savings and relationship effects remain unknown.", "",
    "## Missing evidence check", "",
    "A second pass removed one invoice’s follow-up records. The original balance remained in the denominator. The report withheld the recovery difference, randomisation test and freelancer time comparison. A missing ledger remains different from a verified zero receipt.", "",
    "## Reproduction and limits", "",
    "Run `npm run --silent trial:collections` or append ` -- --json` for the numerical output. The script uses an isolated temporary database, fixed demonstration draws and the existing pilot settlement logic. It neither contacts anyone nor changes live invoices. See the [pilot protocol](stackivo-collections-pilot-protocol.md) for the prospective design.",
  ];
  console.log(process.argv.includes("--json") ? JSON.stringify({ synthetic: true, report, missing }, null, 2) : lines.join("\n"));
} finally {
  await db.close();
}
