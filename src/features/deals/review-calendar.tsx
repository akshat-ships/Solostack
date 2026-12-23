"use client";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { calendarText, type ScheduledReview } from "./schedule";

export function CalendarDownload({ rows, today }: { rows: ScheduledReview[]; today: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-background px-4 py-3 sm:px-6">
      <p className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
        Save the visible review dates to your calendar. The file omits names and amounts. Changes in
        Deals won’t update it.
      </p>
      <Button
        variant="outline"
        className="min-h-11"
        onClick={() => {
          const text = calendarText(rows, today, new Date());
          const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
          const a = document.createElement("a");
          a.href = url;
          a.download = "Stackivo-review-dates.ics";
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 30000);
        }}
      >
        <CalendarDays />
        Download dates
      </Button>
    </div>
  );
}
