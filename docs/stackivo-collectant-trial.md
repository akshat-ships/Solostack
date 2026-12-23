# Collectant controlled comparison rehearsal

**Fictional data with no treatment effect.** All payment dates, amounts and time reports were fixed independently of the assigned group. The results show how chance alone can produce a difference.

## Recovery from enrollment

The rehearsal assigned 16 payers covering 20 overdue invoices. Each group started with eight payers, ten invoices and ₹2,70,000 outstanding. All invoices remain in the analysis, including those with no payment.

| Checkpoint | Supervised receipts | Usual receipts | Supervised share | Usual share | Difference |
|---|---:|---:|---:|---:|---:|
| Day 14 | ₹37,500 | ₹87,500 | 13.9% | 32.4% | -18.5 pp |
| Day 30 (primary) | ₹80,000 | ₹1,50,000 | 29.6% | 55.6% | -25.9 pp |
| Day 60 | ₹1,75,000 | ₹2,05,000 | 64.8% | 75.9% | -11.1 pp |

Difference is the supervised share minus the usual-practice share in percentage points. The day-30 test examined all 256 ways to flip the eight matched pairs. Under the assumption that assignment has no effect, 42.2% of those allocations produce an absolute difference at least as large as this one. This calculation illustrates uncertainty in a small pilot.

## Day-30 effort

| Group | Freelancer min per invoice | Operator min per invoice | Contacts per invoice | Cases with incidents |
|---|---:|---:|---:|---:|
| Supervised | 15.2 | 2.6 | 1.7 | 0 of 10 |
| Usual practice | 11.2 | 1.4 | 1.7 | 0 of 10 |

All effort values are scripted totals for the first 30 days. Real time savings and relationship effects remain unknown.

## Missing evidence check

A second pass removed one invoice’s follow-up records. The original balance remained in the denominator. The report withheld the recovery difference, randomisation test and freelancer time comparison. A missing ledger remains different from a verified zero receipt.

## Reproduction and limits

Run `npm run --silent trial:collections` or append ` -- --json` for the numerical output. The script uses an isolated temporary database, fixed demonstration draws and the existing pilot settlement logic. It neither contacts anyone nor changes live invoices. See the [pilot protocol](stackivo-collections-pilot-protocol.md) for the prospective design.
