"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { saveReminderScheduleAction } from "../actions";

const CHOICES: Array<{ offset: number; label: string }> = [
  { offset: -7, label: "7 days before" },
  { offset: -3, label: "3 days before" },
  { offset: -1, label: "1 day before" },
  { offset: 0, label: "On the due date" },
  { offset: 1, label: "1 day after" },
  { offset: 3, label: "3 days after" },
  { offset: 7, label: "7 days after" },
  { offset: 14, label: "14 days after" },
  { offset: 21, label: "21 days after" },
  { offset: 30, label: "30 days after" },
  { offset: 45, label: "45 days after" },
];

/** Settings → Invoices: pick which days clients are reminded (Track 2.2). */
export function ReminderScheduleEditor({ initial, disabled }: { initial: number[]; disabled?: boolean }) {
  const [selected, setSelected] = React.useState<number[]>(initial);
  const [saving, setSaving] = React.useState(false);
  const dirty = [...selected].sort((a, b) => a - b).join() !== [...initial].sort((a, b) => a - b).join();

  const toggle = (o: number) =>
    setSelected((cur) => (cur.includes(o) ? cur.filter((x) => x !== o) : cur.length >= 8 ? cur : [...cur, o]));

  return (
    <div className={cn("space-y-3", disabled && "pointer-events-none opacity-50")}>
      <p className="text-sm font-medium">When to remind clients</p>
      <div className="flex flex-wrap gap-2">
        {CHOICES.map((c) => (
          <button
            key={c.offset}
            type="button"
            onClick={() => toggle(c.offset)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs transition-colors",
              selected.includes(c.offset) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
            aria-pressed={selected.includes(c.offset)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Up to 8. Later reminders get firmer; the last one is a final notice. Reminders pause automatically when a client
        reports a payment, and only ask for what&apos;s still due.
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!dirty || saving}
        onClick={async () => {
          setSaving(true);
          const res = await saveReminderScheduleAction(selected);
          setSaving(false);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        }}
      >
        {saving ? "Saving…" : "Save schedule"}
      </Button>
    </div>
  );
}
