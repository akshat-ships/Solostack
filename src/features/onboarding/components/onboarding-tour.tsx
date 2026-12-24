"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";
import { markOnboardingTourDoneAction } from "@/features/onboarding/actions";

/**
 * First-run guided spotlight tour.
 *
 * Dependency-free product walkthrough that dims the app, spotlights a real UI
 * element (sidebar nav item / AI trigger) and shows an animated tooltip with
 * Back / Next / Skip. The whole overlay is portaled to `document.body` so it
 * escapes the dashboard's transformed `animate-page-enter` container — without
 * that, `position: fixed` would resolve against the (tall) page content instead
 * of the viewport, pushing the card below the fold.
 *
 * When a step's target isn't on screen (e.g. the sidebar is hidden on mobile)
 * the step gracefully falls back to a centered card. Completion is persisted
 * per-account (DB) + guarded per-session.
 *
 * Anchors live on real elements via `data-tour="..."`:
 *   - sidebar links use their href (e.g. data-tour="/dashboard/clients")
 *   - the AI trigger uses data-tour="ai-assistant"
 */

const SESSION_KEY = "stackivo:onboarding-tour:shown";

interface TourStep {
  /** CSS selector of the element to spotlight. Omit for a centered step. */
  target?: string;
  pose: CrewPose;
  title: string;
  body: string;
}

const STEPS: TourStep[] = [
  {
    pose: "ivo-wave",
    title: "A quick look around",
    body: "A few stops, and you can leave whenever you like.",
  },
  {
    target: '[data-tour="/dashboard"]',
    pose: "ivo-point",
    title: "Home shows what needs you",
    body: "What you’re owed, what’s moving and what to do next. Start here each day.",
  },
  {
    target: '[data-tour="/dashboard/collectant"]',
    pose: "collectant-work",
    title: "Collectant gets you paid",
    body: "Bring one client who hasn’t paid. You approve every message before it goes out.",
  },
  {
    target: '[data-tour="/dashboard/invoices"]',
    pose: "ivo-paper",
    title: "Send an invoice",
    body: "With GST or without, and in another currency for clients abroad.",
  },
  {
    target: '[data-tour="/dashboard/settings"]',
    pose: "ivo-point",
    title: "Say where clients pay you",
    body: "Add your UPI or bank details in Settings. The money goes straight to you, never through us.",
  },
  {
    target: '[data-tour="ai-assistant"]',
    pose: "ivo-think",
    title: "Ask me anything",
    body: "Tell me what you need in your own words and I’ll prepare a draft for you to check.",
  },
  {
    pose: "ivo-cheer",
    title: "That’s it",
    body: "You can see this tour again from Help.",
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function OnboardingTour({ done = false }: { done?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mounted, setMounted] = React.useState(false);
  const [active, setActive] = React.useState(false);
  const [step, setStep] = React.useState(0);
  const [rect, setRect] = React.useState<Rect | null>(null);

  React.useEffect(() => setMounted(true), []);

  // Only runs when replayed (?tour=1, from Help).
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const forced = new URLSearchParams(window.location.search).get("tour") === "1";
    if (forced) {
      setStep(0);
      const t = window.setTimeout(() => setActive(true), 300);
      return () => window.clearTimeout(t);
    }
    // No auto-start: new users land on the first-payment checklist, which
    // is the guide. A 12-stop sidebar tour right after signup was one more
    // screen to dismiss. Replay stays available from Help (?tour=1).
  }, [pathname, done]);

  const finish = React.useCallback(() => {
    setActive(false);
    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* ignore */
    }
    void markOnboardingTourDoneAction().catch(() => null);
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("tour") === "1"
    ) {
      router.replace("/dashboard");
    }
  }, [router]);

  const goNext = React.useCallback(() => {
    setStep((s) => {
      if (s >= STEPS.length - 1) {
        finish();
        return s;
      }
      return s + 1;
    });
  }, [finish]);
  const goBack = React.useCallback(() => setStep((s) => Math.max(0, s - 1)), []);

  const current = STEPS[step];

  // Measure the current target (after scrolling it into view) and keep it fresh
  // on resize / scroll. Falls back to a centered card when absent.
  React.useEffect(() => {
    if (!active || !current) return;
    if (!current.target) {
      setRect(null);
      return;
    }
    const el = document.querySelector(current.target) as HTMLElement | null;
    if (!el) {
      setRect(null);
      return;
    }
    try {
      el.scrollIntoView({ block: "center", inline: "nearest" });
    } catch {
      /* ignore */
    }
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setRect(null);
        return;
      }
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [active, current, step]);

  // Keyboard: Esc skips, Enter / -> advances, <- goes back.
  React.useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight" || e.key === "Enter") goNext();
      else if (e.key === "ArrowLeft") goBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, finish, goNext, goBack]);

  if (!mounted || !active || !current) return null;

  const isLast = step === STEPS.length - 1;
  const pad = 6;

  // Tooltip placement: beside the target when there's room, else below, else
  // above, else centered. Clamped to the viewport (correct because we portal to
  // body — no transformed ancestor to skew `position: fixed`).
  const TOOLTIP_W = 340;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let tipStyle: React.CSSProperties;
  if (rect) {
    const spaceRight = vw - (rect.left + rect.width);
    const spaceBelow = vh - (rect.top + rect.height);
    if (spaceRight > TOOLTIP_W + 32) {
      tipStyle = {
        top: Math.min(Math.max(16, rect.top - 8), vh - 300),
        left: rect.left + rect.width + 16,
        width: TOOLTIP_W,
      };
    } else if (spaceBelow > 260) {
      tipStyle = {
        top: rect.top + rect.height + 14,
        left: Math.min(Math.max(16, rect.left), Math.max(16, vw - TOOLTIP_W - 16)),
        width: TOOLTIP_W,
      };
    } else {
      tipStyle = {
        top: Math.max(16, rect.top - 240),
        left: Math.min(Math.max(16, rect.left), Math.max(16, vw - TOOLTIP_W - 16)),
        width: TOOLTIP_W,
      };
    }
  } else {
    tipStyle = {
      top: "50%",
      left: "50%",
      width: Math.min(TOOLTIP_W, vw - 32),
      transform: "translate(-50%, -50%)",
    };
  }

  const overlay = (
    <div
      className="fixed inset-0 z-[10000] animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="A quick look around"
      onClick={(e) => {
        if (e.target === e.currentTarget) goNext();
      }}
    >
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-lg ring-2 ring-primary transition-all duration-300 ease-out"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.55)",
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-[rgba(2,6,23,0.55)] backdrop-blur-[1px]" />
      )}

      <div
        key={step}
        className="absolute rounded-2xl border border-border bg-card p-4 shadow-2xl animate-in fade-in zoom-in-95 slide-in-from-bottom-1 duration-200"
        style={tipStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex gap-3.5">
          <LiveCrew
            key={current.pose}
            pose={current.pose}
            className="size-16 "
          />
          <div className="min-w-0" aria-live="polite">
            <h3 className="font-sans text-lg font-semibold tracking-normal">{current.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{current.body}</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-1.5">
          <span className="mr-auto text-sm text-muted-foreground">
            {step + 1} of {STEPS.length}
          </span>
          {step > 0 && (
            <Button type="button" variant="ghost" className="px-3" onClick={goBack}>
              Back
            </Button>
          )}
          {!isLast && (
            <Button type="button" variant="ghost" className="px-3" onClick={finish}>
              Skip
            </Button>
          )}
          <Button type="button" onClick={isLast ? finish : goNext}>
            {isLast ? "Done" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
