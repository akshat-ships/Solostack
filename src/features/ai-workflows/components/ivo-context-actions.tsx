"use client";

import { ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CrewFace } from "@/features/crew/crew";
import { cn } from "@/lib/utils";
import { openIvo, openIvoMoneyAction } from "./ivo-entry-point";
import type { IvoResourceReference } from "@/features/ai-workflows/resource-mentions";
import type { MoneyActionRequest } from "@/features/ai-workflows/money-action-types";

export type IvoContextAction =
  | {
      label: string;
      prompt: string;
      resources?: Array<IvoResourceReference & { label: string; subtitle: string }>;
    }
  | {
      label: string;
      /** Track 4.4: opens Ivo on an approval card — nothing runs until approved there. */
      moneyAction: MoneyActionRequest;
    };

interface IvoContextActionsProps {
  title: string;
  description?: string;
  actions: IvoContextAction[];
  className?: string;
}

export function IvoContextActions({
  title,
  description,
  actions,
  className,
}: IvoContextActionsProps) {
  if (actions.length === 0) return null;

  return (
    <section
      className={cn(
        "rounded-2xl border bg-card p-4",
        className,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <CrewFace who="ivo" />
          <div className="min-w-0">
            <h2 className="font-semibold">{title}</h2>
            {description ? (
              <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap gap-2 sm:justify-end">
          {actions.map((action, index) => (
            <Button
              key={`${action.label}-${index}`}
              type="button"
              size="sm"
              variant={index === 0 ? "secondary" : "outline"}
              className="max-w-full gap-1.5"
              onClick={() =>
                "moneyAction" in action ? openIvoMoneyAction(action.moneyAction) : openIvo(action.prompt, action.resources)
              }
            >
              {"moneyAction" in action ? <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> : null}
              <span className="truncate">{action.label}</span>
            </Button>
          ))}
        </div>
      </div>
    </section>
  );
}
