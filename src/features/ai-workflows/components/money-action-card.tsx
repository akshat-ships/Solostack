"use client";

/**
 * Track 4.2 — the approval card for an Ivo money/compliance action. Nothing
 * runs until the user presses the confirm button on THIS card; the card
 * shows exactly what will happen, and becomes a receipt once done.
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MoneyActionCard } from "../money-action-types";

export type MoneyActionOutcome = { ok: true; message: string; url?: string | null } | { ok: false; error: string };

export function MoneyActionCardBlock({
  card,
  onApprove,
}: {
  card: MoneyActionCard;
  onApprove: () => Promise<MoneyActionOutcome>;
}) {
  const [state, setState] = React.useState<"idle" | "busy" | "done" | "cancelled" | "failed">("idle");
  const [message, setMessage] = React.useState<string | null>(null);
  const router = useRouter();

  const approve = async () => {
    if (state !== "idle" && state !== "failed") return;
    setState("busy");
    const res = await onApprove();
    if (res.ok) {
      setState("done");
      setMessage(res.message);
      if (res.url) window.open(res.url, "_blank", "noopener,noreferrer");
      // The page behind Ivo (money brief, invoice, collections) still showed
      // the claim / overdue row as if nothing happened.
      router.refresh();
    } else {
      setState("failed");
      setMessage(res.error);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
      <div className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 space-y-1">
          <p className="font-semibold">{card.title}</p>
          {card.lines.map((l) => (
            <p key={l} className="text-muted-foreground">
              {l}
            </p>
          ))}
        </div>
      </div>
      <p className={card.tone === "money" ? "font-medium text-foreground" : "text-foreground"}>{card.effect}</p>

      {state === "done" ? (
        <p className="flex items-center gap-2 text-success-strong">
          <CheckCircle2 className="h-4 w-4" /> {message}
        </p>
      ) : state === "cancelled" ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <XCircle className="h-4 w-4" /> Cancelled — nothing was changed.
        </p>
      ) : (
        <>
          {state === "failed" && message ? <p className="text-destructive-strong">{message}</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={approve} disabled={state === "busy"}>
              {state === "busy" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              {card.confirmLabel}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setState("cancelled")} disabled={state === "busy"}>
              Cancel
            </Button>
            {card.href ? (
              <Link href={card.href} className="text-xs text-muted-foreground underline-offset-2 hover:underline">
                Open record
              </Link>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
