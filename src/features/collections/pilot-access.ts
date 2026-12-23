/** A deployment allowlist, not a subscription entitlement. Disabled by default. */
export function canAccessPilot(orgId: string | null, role: string | null, allowedOrgIds: string | undefined): boolean {
  return Boolean(orgId && (role === "owner" || role === "admin" || role === "member") && allowedOrgIds?.split(",").map((s) => s.trim()).includes(orgId));
}

/** Independent preview allowlist; never implies permission to use the live pilot. */
export function canAccessCollectantPreview(orgId: string | null, role: string | null, allowedOrgIds: string | undefined): boolean {
  return canAccessPilot(orgId, role, allowedOrgIds);
}

export function canEnrollPilotInvoice(invoice: { clientId: string | null; dueDate: string | null; status: string; payableNow: number }, today: string): boolean {
  return Boolean(invoice.clientId && invoice.dueDate && invoice.dueDate < today && ["sent", "viewed", "overdue", "partially_paid"].includes(invoice.status) && Number.isFinite(invoice.payableNow) && invoice.payableNow > 0);
}
