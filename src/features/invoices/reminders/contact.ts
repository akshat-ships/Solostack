// A manual follow-up still respects a client's contact hold, even when automatic
// scheduling is disabled. An unverified payment report is a reason to check the bank.
export function contactHold(input: {
  invoicePaused: boolean;
  clientPaused: boolean;
  clientNeedsReview: boolean;
  paymentReported: boolean;
}) {
  if (input.paymentReported) return "Check the reported payment in your bank before following up.";
  if (input.clientNeedsReview) return "Review the client details before following up.";
  if (input.clientPaused) return "Reminders are paused for this client.";
  if (input.invoicePaused) return "Reminders are paused for this invoice.";
  return null;
}
