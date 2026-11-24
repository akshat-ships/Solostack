"use client";

import { ShieldCheck, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { computeInvoiceMsme } from "@/features/compliance/msme/snapshot";
import { addDays } from "@/features/compliance/rules";
import type { BusinessProfile } from "@/features/onboarding/types";
import type { ClientRecord } from "@/features/clients/server";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Under the due-date field: tells an MSME-registered user when the term is
 * longer than the MSMED Act's 45-day cap, and offers to fix it (Track 1.3).
 */
export function MsmeTermsHint({
  profile,
  client,
  issueDate,
  dueDate,
  onUseLegalDueDate,
}: {
  profile: BusinessProfile | null;
  client: ClientRecord | null;
  issueDate: string | undefined;
  dueDate: string | undefined;
  onUseLegalDueDate: (iso: string) => void;
}) {
  if (!profile?.udyamNumber || !client || !issueDate || !dueDate) return null;
  if (!ISO.test(issueDate) || !ISO.test(dueDate) || dueDate < issueDate) return null;
  const r = computeInvoiceMsme({
    seller: { udyamNumber: profile.udyamNumber, udyamCategory: profile.udyamCategory },
    clientIsForeign: client.isForeign,
    hasClient: true,
    issueDate,
    dueDate,
  });
  if (!r.msme_applicable) return null;

  if (r.capped) {
    const legal = addDays(issueDate, 45);
    return (
      <div className="mt-2 flex flex-col gap-2 rounded-lg border border-warning-subtle bg-warning-subtle p-3 text-xs text-warning-strong sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {r.agreedDays}-day terms. As an MSME, the law caps payment at 45 days — interest runs from{" "}
          {legal} whatever this date says.
        </span>
        <Button type="button" size="sm" variant="outline" onClick={() => onUseLegalDueDate(legal)}>
          Use 45 days
        </Button>
      </div>
    );
  }
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
      <ShieldCheck className="h-3.5 w-3.5" /> MSMED Act protection applies — interest if paid after {r.msme_due_date}.
    </p>
  );
}
