"use client";
import { CrewFace } from "@/features/crew/crew";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { IvoResourceReference } from "@/features/ai-workflows/resource-mentions";
import type { MoneyActionRequest } from "@/features/ai-workflows/money-action-types";

export const IVO_ASK_EVENT = "stackivo:ask-ivo";

export interface IvoAskDetail {
  prompt?: string;
  resources?: Array<IvoResourceReference & { label: string; subtitle: string }>;
  /** Track 4.3/4.4: open Ivo straight to an approval card (no model call). */
  moneyAction?: MoneyActionRequest;
}

interface IvoEntryPointProps
  extends Omit<ButtonProps, "children" | "onClick"> {
  prompt?: string;
  label?: string;
  iconOnly?: boolean;
  resources?: IvoAskDetail["resources"];
}

export function openIvo(prompt?: string, resources?: IvoAskDetail["resources"]) {
  window.dispatchEvent(
    new CustomEvent<IvoAskDetail>(IVO_ASK_EVENT, {
      detail: { prompt, resources },
    }),
  );
}

/** Open Ivo with an approval card for one money action. Nothing runs until approved there. */
export function openIvoMoneyAction(request: MoneyActionRequest) {
  window.dispatchEvent(new CustomEvent<IvoAskDetail>(IVO_ASK_EVENT, { detail: { moneyAction: request } }));
}

export function IvoEntryPoint({
  prompt,
  label = "Ask Ivo",
  iconOnly = false,
  resources,
  className,
  variant = "outline",
  size = "sm",
  ...props
}: IvoEntryPointProps) {
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn("gap-1.5", className)}
      onClick={() => openIvo(prompt, resources)}
      {...props}
    >
      <CrewFace who="ivo" className="size-5 rounded-full" />
      {iconOnly ? <span className="sr-only">{label}</span> : label}
    </Button>
  );
}
