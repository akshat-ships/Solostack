/**
 * Turn an email-provider error into one sentence a freelancer can act on.
 * Raw provider text (IP allow-lists, API codes) stays in the delivery log;
 * users see what happened and what to do.
 */
export function friendlyEmailError(raw: string | null | undefined): string {
  const e = (raw ?? "").toLowerCase();
  if (!e) return "The email didn't go out.";
  if (e.includes("unrecognised ip") || e.includes("unrecognized ip") || e.includes("authorised_ips") || e.includes("not configured") || e.includes("dry_run")) {
    return "Our email service didn't send it — a problem on our side, not with your client's address.";
  }
  if (e.includes("suppressed") || e.includes("bounce") || e.includes("invalid email") || e.includes("blocked recipient")) {
    return "Your client's email address bounced earlier, so we didn't try again — check the address on the client.";
  }
  if (e.includes("rate") || e.includes("too many") || e.includes("limit")) {
    return "Too many emails went out in a short time; this one was held back.";
  }
  return "The email didn't go out.";
}
