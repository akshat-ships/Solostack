"use client";

import { cn } from "@/lib/utils";
import { LiveCrew } from "@/features/crew/live-crew";
import { QUICK_ACTIONS } from "../assistant-helpers";

const SUPPORT_ENABLED = true;

/**
 * The panel's welcome screen: Ivo and a time-of-day greeting, the core
 * workflow grid, and the support row. Presentation only; mode selection is a
 * callback so this file stays free of panel state.
 */
export function IvoEmptyState({
  greeting,
  userFirstName,
  activeMode,
  onSelectMode,
  pagePrompts,
  onPagePrompt,
}: {
  greeting: string;
  userFirstName?: string | null;
  activeMode: string;
  onSelectMode: (mode: (typeof QUICK_ACTIONS)[number]["mode"]) => void;
  /** Prompts grounded in the section the panel was opened from. */
  pagePrompts?: string[];
  onPagePrompt?: (prompt: string) => void;
}) {
  return (
    <div className="motion-safe:animate-page-enter">
      <div className="flex items-center gap-4 pb-6">
        <LiveCrew pose="ivo-wave" className="h-24 w-24 shrink-0" />
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            {greeting}
            {userFirstName ? `, ${userFirstName}` : ""}
          </h2>
          <p className="mt-1 text-muted-foreground">
            Tell me what you need the way you’d say it to a friend. I check with you before anything is
            sent.
          </p>
        </div>
      </div>

      {/* Section-aware prompts: one tap sends the question this page answers.
          Staggered 40ms, capped at three, same entrance grammar as chips. */}
      {pagePrompts && pagePrompts.length > 0 && onPagePrompt ? (
        <div className="mb-4 flex flex-wrap gap-2">
          {pagePrompts.slice(0, 3).map((prompt, i) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onPagePrompt(prompt)}
              style={{ animationDelay: `${i * 40}ms` }}
              className="animate-row inline-flex items-center gap-1.5 rounded-full border min-h-10 bg-card px-4 text-left text-sm font-semibold transition-colors hover:border-primary/40"
            >
              {prompt}
            </button>
          ))}
        </div>
      ) : null}

      {/* Even 2-column grid of the six core workflows (the panel is portaled,
          so viewport `md:` breakpoints don't reflect its real width — a fixed
          2-col grid stays balanced at any size). Support gets its own
          full-width row below so nothing is left orphaned. */}
      <div className="grid grid-cols-2 gap-2">
        {QUICK_ACTIONS.filter((a) => a.mode !== "support").map((action, i) => (
          <button
            key={action.mode}
            type="button"
            onClick={() => onSelectMode(action.mode)}
            style={{ animationDelay: `${i * 45}ms` }}
            className={cn(
              "group flex items-center gap-2.5 rounded-2xl border bg-card p-3 text-left transition-colors hover:border-primary/40 motion-safe:animate-page-enter",
              activeMode === action.mode && "border-primary/50 bg-primary/5 ring-1 ring-primary/20",
            )}
            title={action.description}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <action.icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 truncate text-sm font-semibold leading-tight">
              {action.title}
            </span>
          </button>
        ))}
      </div>

      {SUPPORT_ENABLED && QUICK_ACTIONS.filter((a) => a.mode === "support").map((action) => (
        <button
          key={action.mode}
          type="button"
          onClick={() => onSelectMode(action.mode)}
          className="group mt-2 flex w-full items-center gap-2.5 rounded-2xl border bg-card p-3 text-left transition-colors hover:border-primary/40"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <action.icon className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold leading-tight">
              Ask a question or get help
            </span>
            <span className="block text-xs text-muted-foreground">
              Guides, your account, or a message to the team
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
