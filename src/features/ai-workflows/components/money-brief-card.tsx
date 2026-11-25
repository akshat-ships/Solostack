"use client";

/**
 * Track 4.3 — the daily money brief. Money items open an Ivo approval card
 * (nothing runs from here); other items link to the page that has the fix.
 */

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { openIvo, openIvoMoneyAction } from "./ivo-entry-point";
import { formatBriefAmount, type BriefAction, type BriefItem, type MoneyBrief } from "../money-brief";

const KIND_DOT: Record<BriefItem["kind"], string> = {
  claim: "bg-info",
  milestone: "bg-success",
  msme: "bg-destructive",
  overdue: "bg-warning",
  due_today: "bg-warning",
  gst_return: "bg-info",
  gst_frequency: "bg-muted-foreground",
  doc_errors: "bg-destructive",
  credit_cutoff: "bg-warning",
  tds: "bg-muted-foreground",
};

function ActionButton({ action, readOnly, primary }: { action: BriefAction; readOnly: boolean; primary: boolean }) {
  const variant = primary ? "default" : "ghost";
  if (action.type === "open") {
    return (
      <Button asChild size="sm" variant={primary ? "outline" : "ghost"} className="h-8 text-xs">
        <Link href={action.href}>{action.label}</Link>
      </Button>
    );
  }
  if (readOnly) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant={variant}
      className="h-8 text-xs"
      onClick={() => (action.type === "money" ? openIvoMoneyAction(action.request) : openIvo(action.prompt))}
    >
      {action.type === "ask" ? <Sparkles className="mr-1 h-3 w-3" /> : null}
      {action.label}
    </Button>
  );
}

export function MoneyBriefCard({
  brief,
  readOnly,
  variant = "dashboard",
}: {
  brief: MoneyBrief;
  readOnly: boolean;
  variant?: "dashboard" | "compact";
}) {
  const compact = variant === "compact";
  return (
    <section className={cn("rounded-lg border bg-card", compact ? "p-3" : "p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-micro font-semibold uppercase tracking-[0.18em] text-muted-foreground">Today&apos;s money brief</p>
          <p className={cn("mt-1 font-semibold", compact ? "text-sm" : "text-base")}>{brief.headline}</p>
        </div>
        {!compact ? (
          <Link href="/dashboard/collections" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Collections <ArrowRight className="h-3 w-3" />
          </Link>
        ) : null}
      </div>

      {!compact && brief.stats.outstanding > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Outstanding", brief.stats.outstanding],
            ["Overdue", brief.stats.overdue],
            ["Likely this week", brief.stats.likelyThisWeek],
            ["Long overdue", brief.stats.stuck],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-lg border p-2">
              <p className="text-micro text-muted-foreground">{label}</p>
              <p className="text-sm font-semibold tabular-nums">{formatBriefAmount(value as number, "INR")}</p>
            </div>
          ))}
        </div>
      ) : null}

      {brief.allClear ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <CheckCircle2 className="h-4 w-4 text-success-strong" /> Nothing needs you today.
        </p>
      ) : (
        <ul className={cn("divide-y", compact ? "mt-2" : "mt-3")}>
          {brief.items.slice(0, compact ? 4 : undefined).map((item) => (
            <li key={item.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-2">
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", KIND_DOT[item.kind])} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {item.title}
                    {item.amount ? <span className="ml-2 tabular-nums text-muted-foreground">{formatBriefAmount(item.amount.value, item.amount.currency)}</span> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">{item.detail}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1 pl-4 sm:pl-0">
                <ActionButton action={item.primary} readOnly={readOnly} primary />
                {item.secondary ? <ActionButton action={item.secondary} readOnly={readOnly} primary={false} /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!brief.allClear && !readOnly ? (
        <p className="mt-2 text-micro text-muted-foreground">Money actions open Ivo with an approval card — nothing happens until you approve.</p>
      ) : null}
    </section>
  );
}
