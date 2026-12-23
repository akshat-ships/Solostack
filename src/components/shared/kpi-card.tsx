import * as React from "react";
import { type LucideIcon, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: string;
  delta?: { value: string; trend: "up" | "down" | "neutral" };
  icon?: LucideIcon;
  className?: string;
}

export function KpiCard({ label, value, delta, icon: Icon, className }: KpiCardProps) {
  const TrendIcon = delta?.trend === "down" ? TrendingDown : TrendingUp;
  return (
    <Card className={cn(className)}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">{label}</p>
          {Icon ? (
            <span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
              <Icon className="h-4 w-4" />
            </span>
          ) : null}
        </div>
        <p className="figure mt-2 text-2xl">{value}</p>
        {delta ? (
          <div
            className={cn(
              "mt-2 flex items-center gap-1 text-xs font-medium",
              delta.trend === "up" && "text-success-strong",
              delta.trend === "down" && "text-destructive",
              delta.trend === "neutral" && "text-muted-foreground",
            )}
          >
            {delta.trend !== "neutral" ? <TrendIcon className="h-3.5 w-3.5" /> : null}
            {delta.value}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
