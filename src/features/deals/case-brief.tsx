"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { caseBrief } from "./recovery";
import type { Deal } from "./model";

export function CaseBrief({
  deal,
  today,
  restricted,
}: {
  deal: Deal;
  today: string;
  restricted: boolean;
}) {
  const [include, setInclude] = useState(false);
  const [opened, setOpened] = useState(false);
  const text = opened ? caseBrief(deal, today, restricted, include) : "";
  return (
    <details
      className="min-w-0 border-t pt-1"
      onToggle={(e) => {
        setOpened(e.currentTarget.open);
        if (!e.currentTarget.open) setInclude(false);
      }}
    >
      <summary className="cursor-pointer py-3 text-sm font-medium">Private payment record</summary>
      {opened && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Review the record before downloading. It includes the project, payer and amounts. Nothing is
            sent.
          </p>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-5 shrink-0"
              checked={include}
              onChange={(e) => setInclude(e.target.checked)}
            />
            Include source notes and credit references
          </label>
          <pre
            className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border bg-background p-3 font-sans text-sm leading-6"
            tabIndex={0}
          >
            {text}
          </pre>
          <Button
            variant="outline"
            type="button"
            className="min-h-11"
            onClick={() => {
              const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
              const link = document.createElement("a");
              link.href = url;
              link.download = "Stackivo-payment-record-" + today + ".txt";
              link.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 30000);
            }}
          >
            Download record <Download />
          </Button>
        </div>
      )}
    </details>
  );
}
