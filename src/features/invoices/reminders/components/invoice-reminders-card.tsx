"use client";

import * as React from "react";
import { toast } from "sonner";
import { BellRing, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { contactHold } from "../contact";
import {
  prepareWhatsappReminderAction,
  sendReminderNowAction,
  setInvoiceRemindersPausedAction,
} from "../actions";

export interface ReminderHistoryItem {
  at: string;
  channel: "email" | "whatsapp";
  label: string;
}

/** Invoice page: reminder status, history, send now, WhatsApp, pause (Track 2.2). */
export function InvoiceRemindersCard(props: {
  invoiceId: string;
  paused: boolean;
  clientPaused: boolean;
  sellerOff: boolean;
  paymentReported: boolean;
  nextReminder: string | null;
  history: ReminderHistoryItem[];
  canPrepareWhatsapp: boolean;
  clientNeedsReview: boolean;
  hasClientEmail: boolean;
  readOnly: boolean;
}) {
  const [paused, setPaused] = React.useState(props.paused);
  const [busy, setBusy] = React.useState(false);

  const hold = contactHold({
    invoicePaused: paused,
    clientPaused: props.clientPaused,
    clientNeedsReview: props.clientNeedsReview,
    paymentReported: props.paymentReported,
  });
  const status =
    hold ??
    (props.sellerOff
      ? "Automatic reminders are off in invoice settings."
      : props.nextReminder
        ? "Next reminder on " + props.nextReminder + "."
        : "No automatic reminders scheduled.");

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
              Reminders
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{status}</p>
          </div>
          <BellRing className="h-5 w-5 text-muted-foreground" />
        </div>

        {!props.readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="min-h-11"
              variant="outline"
              disabled={busy || !!hold || !props.hasClientEmail}
              title={hold ?? (props.hasClientEmail ? undefined : "Add the client's email first")}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await sendReminderNowAction(props.invoiceId);
                  if (res.ok) toast.success(res.message);
                  else toast.error(res.error);
                } catch {
                  toast.error("Couldn’t confirm delivery. Check reminder history before trying again.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Send className="h-4 w-4" /> Email reminder now
            </Button>
            {props.canPrepareWhatsapp && !hold && (
              <Button
                variant="outline"
                className="min-h-11"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const url = await prepareWhatsappReminderAction(props.invoiceId);
                    if (!url) {
                      toast.error("Check the balance, payment reports and reminder settings first.");
                      return;
                    }
                    window.location.assign(url);
                  } catch {
                    toast.error("Couldn’t prepare the reminder. Try again.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <MessageCircle className="size-4" /> WhatsApp
              </Button>
            )}
            <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              Pause for this invoice
              <Switch
                checked={paused}
                disabled={busy}
                onCheckedChange={async (v) => {
                  setBusy(true);
                  try {
                    const res = await setInvoiceRemindersPausedAction(props.invoiceId, v);
                    if (!res.ok) return toast.error(res.error);
                    setPaused(v);
                    toast.success(res.message);
                  } catch {
                    toast.error("Couldn’t confirm this change. Refresh to check the current setting.");
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
          </div>
        )}

        {props.history.length > 0 && (
          <ul className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
            {props.history.slice(0, 8).map((h, i) => (
              <li key={i}>
                {new Date(h.at).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: "Asia/Kolkata",
                })}{" "}
                · {h.channel === "whatsapp" ? "WhatsApp opened" : h.label}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
