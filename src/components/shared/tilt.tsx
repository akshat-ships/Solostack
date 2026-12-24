"use client";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Leans its card toward the mouse. Children marked `tilt-near` or `tilt-front`
 * float above it. Touch screens and reduced motion keep the card flat.
 */
export function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className="min-w-0"
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        // Measured on this flat wrapper, so the lean can't chase itself.
        const box = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty(
          "--tilt-x",
          String(((e.clientX - box.left) / box.width) * 2 - 1),
        );
        e.currentTarget.style.setProperty(
          "--tilt-y",
          String(((e.clientY - box.top) / box.height) * 2 - 1),
        );
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty("--tilt-x");
        e.currentTarget.style.removeProperty("--tilt-y");
      }}
    >
      <div className={cn("tilt h-full", className)}>{children}</div>
    </div>
  );
}
