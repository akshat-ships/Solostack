import type { ReactNode } from "react";
import { Check, Pause } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CrewPose } from "../crew/crew";
import { LiveCrew } from "../crew/live-crew";
import type { Step } from "./agent-work";
import type { DeskMode } from "./sections";

const look = {
  collectant: {
    panel: "bg-crew-collectant-panel",
    ink: "text-crew-collectant-ink",
    tint: "bg-crew-collectant-tint",
  },
  negotiator: {
    panel: "bg-crew-negotiator-panel",
    ink: "text-crew-negotiator-ink",
    tint: "bg-crew-negotiator-tint",
  },
  reviewer: {
    panel: "bg-crew-reviewer-panel",
    ink: "text-crew-reviewer-ink",
    tint: "bg-crew-reviewer-tint",
  },
};

/** The agent's working notes: what it has done, and what it needs. */
export function WorkSteps({ who, steps, title }: { who: DeskMode; steps: Step[]; title?: string }) {
  if (!steps.length) return null;
  return (
    <div className="w-full rounded-2xl bg-card p-4 text-left sm:p-5">
      {title && <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{title}</h2>}
      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className="flex gap-3 motion-safe:animate-page-enter"
            style={{ animationDelay: i * 140 + "ms" }}
          >
            <span
              aria-hidden
              className={cn(
                "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full",
                step.state === "need" ? "border-2 border-dashed border-input" : look[who].tint,
                look[who].ink,
              )}
            >
              {step.state === "done" && <Check className="size-3.5" strokeWidth={3} />}
              {step.state === "hold" && <Pause className="size-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0">
              <span className="block font-semibold leading-snug">{step.title}</span>
              {step.detail && <span className="block text-sm text-muted-foreground">{step.detail}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

type Props = {
  who: DeskMode;
  pose: CrewPose;
  status?: string;
  say: string;
  steps: Step[];
  /** Lays the panel across the page instead of beside the work. */
  wide?: boolean;
  /** Names the case being worked on, and its button. */
  about?: string;
  action?: ReactNode;
  stepsTitle?: string;
  /** Folds the notes on phones, so the work beside them comes sooner. */
  short?: boolean;
};

/** One agent, what it says, and the work behind it. */
export function AgentPanel({
  who,
  pose,
  status,
  say,
  steps,
  wide,
  about,
  action,
  stepsTitle,
  short,
}: Props) {
  const notes = <WorkSteps key={steps.length + say} who={who} steps={steps} title={stepsTitle} />;
  return (
    <section
      aria-label={who[0].toUpperCase() + who.slice(1)}
      className={cn(
        "rounded-2xl border p-5 sm:p-6",
        look[who].panel,
        wide
          ? "grid items-center gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
          : "flex flex-col items-center gap-4 text-center",
      )}
    >
      <div
        className={
          wide
            ? "flex min-w-0 flex-col items-center gap-4 text-center sm:flex-row sm:gap-7 sm:text-left"
            : cn("flex items-center gap-3", short ? "max-lg:text-left lg:flex-col" : "flex-col")
        }
      >
        <LiveCrew
          pose={pose}
          beat={steps.filter((s) => s.state === "done").length}
          className={cn(
            wide ? "h-36 w-40 lg:h-48 lg:w-52" : "h-36 w-44 sm:h-40",
            short && "max-lg:h-24 max-lg:w-24 sm:max-lg:h-24",
          )}
        />
        <div className={cn("min-w-0 space-y-2.5", !wide && !short && "flex flex-col items-center")}>
          {status && (
            <span
              className={cn(
                "inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-sm font-semibold",
                look[who].ink,
              )}
            >
              <span className="size-2 rounded-full bg-current" />
              {status}
            </span>
          )}
          <p
            aria-live="polite"
            className={cn(
              "text-balance font-display font-bold leading-snug tracking-tight",
              wide ? "text-2xl sm:text-3xl" : "text-xl",
            )}
          >
            {say}
          </p>
          {about && <p className="text-muted-foreground">{about}</p>}
          {action && <div className="pt-1.5">{action}</div>}
        </div>
      </div>
      <div className={cn("w-full", short && "max-lg:hidden")}>{notes}</div>
      {short && steps.length > 0 && (
        <details className="w-full rounded-2xl bg-card text-left lg:hidden">
          <summary className="cursor-pointer rounded-2xl px-4 py-3 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {stepsTitle}
          </summary>
          <WorkSteps who={who} steps={steps} />
        </details>
      )}
    </section>
  );
}
