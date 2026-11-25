"use client";

/** Track 4.4: a small button that opens Ivo on an approval card. Nothing runs from here. */

import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openIvoMoneyAction } from "./ivo-entry-point";
import type { MoneyActionRequest } from "../money-action-types";

export function IvoMoneyButton({ label, request }: { label: string; request: MoneyActionRequest }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => openIvoMoneyAction(request)}>
      <ShieldCheck className="h-3.5 w-3.5" />
      {label}
    </Button>
  );
}
