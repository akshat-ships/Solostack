"use client";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tilt } from "@/components/shared/tilt";
import { LiveCrew } from "@/features/crew/live-crew";

const found = [
  ["Read the chat you pasted", "They say it is “with approvals”"],
  ["Found the blocker", "Nobody has named the approver"],
];
const draft =
  "₹15,000 is still open on my side. Could you tell me who is approving it, and when I should expect it?";

/** A made-up case the visitor can answer. Nothing is saved or sent. */
export function HeroCase() {
  const [stage, setStage] = useState<"ready" | "edit" | "approved">("ready");
  const [text, setText] = useState(draft);
  const field = useRef<HTMLTextAreaElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    // The button that was pressed is gone, so move the focus with the work.
    if (moved.current) (stage === "edit" ? field.current : main.current)?.focus({ preventScroll: true });
  }, [stage]);
  const go = (next: typeof stage) => {
    moved.current = true;
    setStage(next);
  };
  const approved = stage === "approved";
  return (
    <div className="relative mb-6 rounded-band bg-crew-collectant-tint/50 p-5 sm:p-9">
      <Tilt>
        <div className="rounded-tile border bg-card p-5 text-sm shadow-xl shadow-foreground/10 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <p>
              <strong className="text-lg font-semibold">Aster House</strong>
              <span className="block text-muted-foreground">Winter launch, 11 days late</span>
            </p>
            <p className="tilt-near font-display text-2xl font-extrabold tabular-nums tracking-tight">
              ₹15,000
            </p>
          </div>
          <ul className="mt-4 space-y-3 border-t pt-4">
            {found.map(([title, line], i) => (
              <li
                key={title}
                className="flex gap-2.5 motion-safe:animate-page-enter"
                style={{ animationDelay: 250 + i * 300 + "ms" }}
              >
                <span className="grid size-[22px] shrink-0 place-items-center rounded-full bg-crew-collectant-tint text-crew-collectant-ink">
                  <Check className="size-3" strokeWidth={3} aria-hidden />
                </span>
                <span>
                  <strong className="font-semibold">{title}</strong>
                  <span className="block text-muted-foreground">{line}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="tilt-near mt-4 rounded-2xl bg-muted px-4 py-3.5">
            <p aria-live="polite" className="font-semibold text-muted-foreground">
              {approved ? "You said yes" : "Ready for your yes"}
            </p>
            {stage === "edit" ? (
              <textarea
                ref={field}
                rows={3}
                maxLength={400}
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-label="Sample message"
                className="mt-1 block w-full resize-none rounded-lg border border-input bg-card px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              />
            ) : (
              <p className="mt-1 break-words">{text}</p>
            )}
          </div>
          {approved && (
            <p className="mt-4 motion-safe:animate-page-enter">
              Now you send it from your own number. Collectant looks again on Wednesday.
            </p>
          )}
          <div className="tilt-near mt-4 flex items-center gap-2 pr-24 sm:pr-28">
            {approved ? (
              <Button
                ref={main}
                variant="outline"
                onClick={() => {
                  setText(draft);
                  go("ready");
                }}
              >
                Start again
              </Button>
            ) : (
              <>
                <Button ref={main} disabled={!text.trim()} onClick={() => go("approved")}>
                  Approve
                </Button>
                {stage === "ready" && (
                  <Button variant="outline" onClick={() => go("edit")}>
                    Edit
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </Tilt>
      <p className="mt-3 text-sm text-crew-collectant-ink">A made-up example. Try it.</p>
      <LiveCrew
        pose={approved ? "collectant-wait" : stage === "edit" ? "collectant-ask" : "collectant-work"}
        className="absolute -bottom-9 -right-1.5 h-32 w-[120px] sm:h-40 sm:w-[150px]"
      />
    </div>
  );
}
