"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { BARTER_KINDS } from "../summary";
import { saveBarterAction, type BarterActionResult } from "../actions";
import type { BarterRecord } from "../server";

interface ClientOption {
  id: string;
  name: string;
}

const selectClass = "block h-9 w-full rounded-lg border bg-background px-3 text-sm";

/** Add or edit a barter deal (Track 1.7). */
export function BarterForm({
  clients,
  today,
  entry,
  trigger,
}: {
  clients: ClientOption[];
  today: string;
  entry?: BarterRecord;
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [kept, setKept] = React.useState(entry?.kept ?? true);
  const [clientId, setClientId] = React.useState(entry?.clientId ?? "");
  const [brandName, setBrandName] = React.useState(entry?.brandName ?? "");
  const [state, action, pending] = useActionState<BarterActionResult | undefined, FormData>(saveBarterAction, undefined);

  React.useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(state.message ?? "Saved");
      setOpen(false);
    } else toast.error(state.error);
  }, [state]);

  return (
    <>
      {trigger ? (
        <span onClick={() => setOpen(true)}>{trigger}</span>
      ) : (
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> Log a barter deal
        </Button>
      )}
      <ResponsiveModal
        open={open}
        onOpenChange={setOpen}
        title={entry ? "Edit barter deal" : "Log a barter deal"}
        description="Products, trips, services or vouchers you got instead of (or as well as) money."
      >
        <form action={action} className="space-y-4 pb-2">
          {entry && <input type="hidden" name="id" value={entry.id} />}
          <input type="hidden" name="kept" value={kept ? "true" : "false"} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="b-client">Brand (client)</Label>
              <select
                id="b-client"
                name="clientId"
                className={selectClass}
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  const c = clients.find((x) => x.id === e.target.value);
                  if (c) setBrandName(c.name);
                }}
              >
                <option value="">Not a client in Stackivo</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-brand">Brand name</Label>
              <Input id="b-brand" name="brandName" required maxLength={160} value={brandName} onChange={(e) => setBrandName(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="b-date">Received on</Label>
              <Input id="b-date" name="receivedOn" type="date" required max={today} defaultValue={entry?.receivedOn ?? today} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-kind">Type</Label>
              <select id="b-kind" name="kind" className={selectClass} defaultValue={entry?.kind ?? "product"}>
                {BARTER_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="b-desc">What you received</Label>
            <Input id="b-desc" name="description" required maxLength={500} placeholder="e.g. Phone X Pro 256GB" defaultValue={entry?.description} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="b-value">Fair value, before GST (₹)</Label>
            <Input id="b-value" name="fairValue" type="number" min="0" step="0.01" required inputMode="decimal" defaultValue={entry?.fairValue} />
            <p className="text-xs text-muted-foreground">
              What it would cost to buy — the retail price on the day, not the brand&apos;s cost.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="b-deliv">What you did for it (optional)</Label>
            <Input id="b-deliv" name="deliverables" maxLength={1000} placeholder="e.g. 1 reel + 3 stories" defaultValue={entry?.deliverables ?? ""} />
          </div>

          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-sm font-medium">Did you keep it?</p>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant={kept ? "default" : "outline"} onClick={() => setKept(true)}>
                Kept it
              </Button>
              <Button type="button" size="sm" variant={!kept ? "default" : "outline"} onClick={() => setKept(false)}>
                Returned it
              </Button>
            </div>
            {!kept && (
              <Input name="returnedOn" type="date" max={today} defaultValue={entry?.returnedOn ?? ""} aria-label="Returned on" />
            )}
            <p className="text-xs text-muted-foreground">
              Kept items count as income. Items returned after the shoot don&apos;t — keep proof of the return.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="b-tds">TDS the brand deducted or paid (₹, if any)</Label>
            <Input id="b-tds" name="tdsAmount" type="number" min="0" step="0.01" defaultValue={entry?.tdsAmount ?? 0} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="b-notes">Notes</Label>
            <Textarea id="b-notes" name="notes" rows={2} maxLength={1000} defaultValue={entry?.notes ?? ""} />
          </div>

          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : entry ? "Save changes" : "Add to log"}
          </Button>
        </form>
      </ResponsiveModal>
    </>
  );
}
