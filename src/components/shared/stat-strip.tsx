import * as React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface StatItem {
  label: string;
  value: React.ReactNode;
  /** One short line under the number: what it counts, or what to do. */
  helper?: React.ReactNode;
  tone?: "default" | "success" | "danger" | "muted";
}

/**
 * The one way the app shows a row of headline numbers: a single bordered
 * panel split into cells (as on Invoices), instead of separate cards that
 * each pick their own padding. 2 columns on phones, up to 4 on wider screens.
 */
export function StatStrip({ items, className }: { items: StatItem[]; className?: string }) {
  const cols =
    items.length >= 4 ? "sm:grid-cols-4" : items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2";
  return (
    <Card className={cn("overflow-hidden", className)}>
      <dl className={cn("grid grid-cols-2", cols)}>
        {items.map((item, i) => (
          <div
            key={item.label}
            className={cn(
              "min-w-0 space-y-1 p-4 sm:p-5",
              // Phones: 2×2 grid, rules between columns and between rows.
              i % 2 === 0 && i < items.length - 1 && "border-r",
              i >= 2 && "border-t",
              // Wider: one row, a rule before every cell but the first.
              "sm:border-r-0 sm:border-t-0",
              i > 0 && "sm:border-l",
            )}
          >
            <dt className="text-micro font-semibold uppercase tracking-widest text-muted-foreground">
              {item.label}
            </dt>
            <dd
              className={cn(
                "truncate text-2xl font-semibold tabular-nums tracking-tight",
                item.tone === "success" && "text-success-strong",
                item.tone === "danger" && "text-destructive",
                item.tone === "muted" && "text-muted-foreground",
              )}
            >
              {item.value}
            </dd>
            {item.helper ? (
              <dd className="text-xs leading-5 text-muted-foreground">{item.helper}</dd>
            ) : null}
          </div>
        ))}
      </dl>
    </Card>
  );
}
