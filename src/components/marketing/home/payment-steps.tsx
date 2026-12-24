"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";
import { pill, siteHeading } from "../site";

const steps: { tab: string; pose: CrewPose; said: string; status: string; text: string }[] = [
  {
    tab: "Reads the chat",
    pose: "collectant-work",
    said: "It is with approvals. Will update you.",
    status: "Nobody has named the approver",
    text: "Paste what your client said. Collectant picks out the details and helps you see what’s really holding it up.",
  },
  {
    tab: "Shows you one message",
    pose: "collectant-ask",
    said: "Who is approving it, and when should I expect it?",
    status: "Waiting for your yes",
    text: "You see the words before anyone else does. Change them, or say no.",
  },
  {
    tab: "Watches the date",
    pose: "collectant-wait",
    said: "Released on Wednesday.",
    status: "Looks again on Wednesday",
    text: "You send it from your own number or email. Collectant remembers when to look again.",
  },
  {
    tab: "Checks it landed",
    pose: "collectant-paid",
    said: "₹15,000 credited",
    status: "You confirmed it",
    text: "“We’ve paid” isn’t paid. A case closes when you see the money in your bank.",
  },
];

export function PaymentSteps() {
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const current = steps[index];

  /** How far the page scrolls while the story holds still. 0 when it doesn't. */
  const travel = () => {
    if (!track.current || !stage.current) return 0;
    const room = track.current.offsetHeight - stage.current.offsetHeight;
    return room > 100 ? room : 0;
  };
  useEffect(() => {
    const follow = () => {
      const room = travel();
      if (!room || !track.current || !stage.current) return;
      const top = parseFloat(getComputedStyle(stage.current).top) || 0;
      const done = Math.max(0, Math.min(1, (top - track.current.getBoundingClientRect().top) / room));
      stage.current.style.setProperty("--story", String(done));
      setIndex(Math.min(steps.length - 1, Math.floor(done * steps.length)));
    };
    window.addEventListener("scroll", follow, { passive: true });
    return () => window.removeEventListener("scroll", follow);
  }, []);
  const choose = (i: number) => {
    const room = travel();
    if (!room || !track.current || !stage.current) return setIndex(i);
    const top = parseFloat(getComputedStyle(stage.current).top) || 0;
    const start = window.scrollY + track.current.getBoundingClientRect().top - top;
    window.scrollTo({ top: start + (room * (i + 0.5)) / steps.length, behavior: "smooth" });
  };

  return (
    <section id="workflow" className="scroll-mt-24">
      <div ref={track} className="story-track">
        <div ref={stage} className="story-stage space-y-6">
          <h2 className={siteHeading}>Watch one late payment move</h2>
          <div role="group" aria-label="Steps" className="flex flex-wrap gap-2">
            {steps.map((s, i) => (
              <button
                key={s.tab}
                type="button"
                aria-pressed={i === index}
                onClick={() => choose(i)}
                className={pill}
              >
                {s.tab}
              </button>
            ))}
          </div>
          <div
            className={cn(
              "relative overflow-hidden rounded-band p-6 transition-colors duration-500 sm:p-10",
              index === steps.length - 1 ? "bg-success-subtle" : "bg-muted",
            )}
          >
            <div className="flex flex-wrap items-center gap-8 lg:min-h-[clamp(340px,calc(100vh-25rem),560px)] lg:gap-14">
              <LiveCrew pose={current.pose} className="size-[190px] max-w-full lg:size-[clamp(300px,calc(100vh-30rem),440px)]" />
              <div
                aria-live="polite"
                className="flex min-h-[190px] flex-[1_1_300px] flex-col items-start justify-center gap-3.5"
              >
                <p
                  key={current.said}
                  className="rounded-2xl rounded-bl-sm border bg-card px-5 py-3.5 text-lg font-semibold motion-safe:animate-crew-pop lg:text-2xl"
                >
                  {current.said}
                </p>
                <span className="rounded-full bg-crew-collectant-tint px-3 py-1 text-sm font-semibold text-crew-collectant-ink">
                  {current.status}
                </span>
                <p className="max-w-[520px] text-muted-foreground lg:text-lg">{current.text}</p>
              </div>
            </div>
            <span
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-[var(--story,0)] bg-crew-collectant-solid"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
