export type Mode = "simple" | "compound";

// Estimates stay local to the calculator. Only recorded receipts affect a case.
export function estimateInterest(
  amount: string,
  annualRate: string,
  due: string,
  through: string,
  mode: Mode,
) {
  const decimal = /^\d+(\.\d{1,2})?$/;
  const principal = Number(amount);
  if (!decimal.test(amount) || principal <= 0 || principal * 100 > Number.MAX_SAFE_INTEGER)
    return { error: "Enter a positive balance with up to two decimal places." } as const;
  if (!decimal.test(annualRate))
    return { error: "Enter a non-negative rate with up to two decimal places." } as const;
  const start = Date.parse(due),
    end = Date.parse(through);
  if (
    ![start, end].every(Number.isFinite) ||
    new Date(start).toISOString().slice(0, 10) !== due ||
    new Date(end).toISOString().slice(0, 10) !== through
  )
    return { error: "Choose a valid due date and calculation date." } as const;
  const days = Math.max(0, (end - start) / 86_400_000);
  const rate = Number(annualRate) / 100;
  const factor =
    mode === "simple" ? (rate * days) / 365 : Math.expm1(Math.log1p(rate / 12) * (days / 30.4375));
  const interest = Math.round(principal * factor * 100);
  const total = Math.round(principal * 100) + interest;
  if (!Number.isSafeInteger(total))
    return { error: "Check the amount, dates and rate. This estimate is too large." } as const;
  return { error: null, principal, days, interest: interest / 100, total: total / 100 } as const;
}
