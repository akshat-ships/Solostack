"use client";

import * as React from "react";
import { toast } from "sonner";
import { BellRing, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { logWhatsappReminderAction, sendReminderNowAction, setInvoiceRemindersPausedAction } from "../actions";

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
  whatsappHref: string | null;
  hasClientEmail: boolean;
  readOnly: boolean;
}) {
  const [paused, setPaused] = React.useState(props.paused);
  const [busy, setBusy] = React.useState(false);

  const status = props.sellerOff
    ? "Automatic reminders are off in Settings → Invoices."
    : props.clientPaused
      ? "Paused for this client."
      : paused
        ? "Paused for this invoice."
        : props.paymentReported
          ? "Paused — the client reported a payment."
          : props.nextReminder
            ? `Next reminder: ${props.nextReminder}.`
            : "No more automatic reminders scheduled.";

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">Reminders</p>
            <p className="mt-1 text-sm text-muted-foreground">{status}</p>
          </div>
          <BellRing className="h-5 w-5 text-muted-foreground" />
        </div>

        {!props.readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !props.hasClientEmail}
              title={props.hasClientEmail ? undefined : "Add the client's email first"}
              onClick={async () => {
                setBusy(true);
                const res = await sendReminderNowAction(props.invoiceId);
                setBusy(false);
                if (res.ok) toast.success(res.message);
                else toast.error(res.error);
              }}
            >
              <Send className="h-4 w-4" /> Email reminder now
            </Button>
            {props.whatsappHref && (
              <Button asChild size="sm" variant="outline">
                <a
                  href={props.whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => void logWhatsappReminderAction(props.invoiceId)}
                >
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </a>
              </Button>
            )}
            <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              Pause for this invoice
              <Switch
                checked={paused}
                onCheckedChange={async (v) => {
                  setPaused(v);
                  const res = await setInvoiceRemindersPausedAction(props.invoiceId, v);
                  if (!res.ok) {
                    setPaused(!v);
                    toast.error(res.error);
                  } else toast.success(res.message);
                }}
              />
            </label>
          </div>
        )}

        {props.history.length > 0 && (
          <ul className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
            {props.history.slice(0, 8).map((h, i) => (
              <li key={i}>
                {new Date(h.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
    timeZone: "Asia/Kolkata",
  })} ·{" "}
                {h.channel === "whatsapp" ? "WhatsApp opened" : h.label}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
