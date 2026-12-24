import * as React from "react";
import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick?: () => void;
    href?: string;
  };
  secondaryAction?: {
    label: string;
    onClick?: () => void;
    href?: string;
  };
  className?: string;
  /**
   * Use inside a Card: no dashed frame, no 220–300px min height, so it
   * doesn't render as a box inside a box. Pass it wherever the empty state sits
   * inside a card.
   */
  compact?: boolean;
  /** Which character shows it. Ivo unless one of the agents owns the page. */
  pose?: CrewPose;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  className,
  compact = false,
  pose = "ivo-think",
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "px-4 py-8" : "min-h-[220px] rounded-2xl border bg-card p-8 sm:min-h-[300px] sm:p-10",
        className,
      )}
    >
      {compact ? (
        Icon && <Icon aria-hidden className="mb-3 size-6 text-muted-foreground" />
      ) : (
        <LiveCrew pose={pose} className="mb-4 h-28 w-36" />
      )}
      <h3 className="font-display text-xl font-bold tracking-tight">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-md text-pretty text-muted-foreground">{description}</p>
      ) : null}
      {action || secondaryAction ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {secondaryAction ? (
            secondaryAction.href ? (
              <Button asChild variant="outline">
                <a href={secondaryAction.href}>{secondaryAction.label}</a>
              </Button>
            ) : (
              <Button variant="outline" onClick={secondaryAction.onClick}>
                {secondaryAction.label}
              </Button>
            )
          ) : null}
          {action ? (
            action.href ? (
              <Button asChild>
                <a href={action.href}>{action.label}</a>
              </Button>
            ) : (
              <Button onClick={action.onClick}>{action.label}</Button>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
