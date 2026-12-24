"use client";
import { useEffect, useRef } from "react";
import { animate, useReducedMotionConfig } from "motion/react";

/** A number that counts to its new value when it changes. Never on first load. */
export function Count({
  value,
  format,
  step = 1,
}: {
  value: number;
  format: (value: number) => string;
  /** Rounds the numbers on the way, such as 100 to skip paise. */
  step?: number;
}) {
  const shown = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  const write = useRef(format);
  const still = useReducedMotionConfig();
  useEffect(() => {
    write.current = format;
  });
  useEffect(() => {
    const from = last.current;
    last.current = value;
    if (from === value || still) return;
    const run = animate(from, value, {
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        if (shown.current)
          shown.current.textContent = write.current(n === value ? value : Math.round(n / step) * step);
      },
    });
    return () => run.stop();
  }, [value, still, step]);
  return (
    <>
      <span className="sr-only">{format(value)}</span>
      <span ref={shown} aria-hidden>
        {format(value)}
      </span>
    </>
  );
}
