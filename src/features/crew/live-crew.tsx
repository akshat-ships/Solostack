"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Crew, type CrewPose } from "./crew";
import type { LivePose, View } from "./live/stage";

type Connection = { saveData?: boolean; effectiveType?: string };
/** Weak phones, slow lines and data savers keep the still picture. */
function roomFor3D() {
  const device = navigator as Navigator & { deviceMemory?: number; connection?: Connection };
  const line = device.connection;
  return !(
    (device.deviceMemory ?? 8) < 4 ||
    line?.saveData ||
    /(^|-)2g$/.test(line?.effectiveType ?? "")
  );
}
/** True when the person hasn't asked for less motion, here or on their device. */
function useMotionAllowed() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const device = window.matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;
    const read = () => setAllowed(!device.matches && root.dataset.reducedMotion !== "true");
    read();
    device.addEventListener("change", read);
    const setting = new MutationObserver(read);
    setting.observe(root, { attributeFilter: ["data-reduced-motion"] });
    return () => {
      device.removeEventListener("change", read);
      setting.disconnect();
    };
  }, []);
  return allowed;
}

const hasBody = (pose: CrewPose): pose is LivePose => !pose.startsWith("face-");

/**
 * A character in live 3D. It looks at the pointer and at what you type, moves
 * between poses, and hops when tapped. Until 3D is ready, or where it isn't
 * wanted, this is the same still picture as `Crew`.
 */
export function LiveCrew({
  pose,
  className,
  alt = "",
  beat,
}: {
  pose: CrewPose;
  className?: string;
  alt?: string;
  /** Counts good news, such as details found. The character hops when it grows. */
  beat?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View | null>(null);
  const latest = useRef(pose);
  const [live, setLive] = useState(false);
  const allowed = useMotionAllowed();
  const lastBeat = useRef(beat ?? 0);

  useEffect(() => {
    if ((beat ?? 0) > lastBeat.current) view.current?.cheer();
    lastBeat.current = beat ?? 0;
  }, [beat]);

  useEffect(() => {
    latest.current = pose;
    if (hasBody(pose)) view.current?.set(pose);
  }, [pose]);

  useEffect(() => {
    const element = canvas.current;
    const frame = element?.parentElement;
    if (!allowed || !element || !frame || !roomFor3D()) return;
    let gone = false;
    let started = false;
    let close = () => {};
    const start = async () => {
      const { join } = await import("./live/stage");
      if (gone || !hasBody(latest.current)) return;
      const joined = join(element, latest.current, () => setLive(false));
      if (!joined) return;
      view.current = joined.view;
      const resize = new ResizeObserver(() => joined.view.size());
      resize.observe(frame);
      close = () => {
        resize.disconnect();
        joined.close();
      };
      // Swap once the first picture is on the canvas.
      requestAnimationFrame(() => requestAnimationFrame(() => !gone && setLive(true)));
    };
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (view.current) {
          view.current.visible = entry.isIntersecting;
          if (entry.isIntersecting) view.current.size();
        }
        if (!entry.isIntersecting || started) return;
        started = true;
        // The page comes first. Safari has no idle callback.
        if ("requestIdleCallback" in window) requestIdleCallback(() => void start(), { timeout: 2500 });
        else setTimeout(() => void start(), 600);
      },
      { rootMargin: "120px" },
    );
    seen.observe(frame);
    return () => {
      gone = true;
      seen.disconnect();
      close();
      view.current = null;
      setLive(false);
    };
  }, [allowed]);

  return (
    <span
      className={cn("relative block shrink-0", className)}
      onPointerDown={(e) => view.current?.tap(e.clientX)}
    >
      <Crew
        key={live ? "still" : pose}
        pose={pose}
        alt={alt}
        className={cn("size-full", live ? "opacity-0" : "motion-safe:animate-crew-pop")}
      />
      <canvas
        ref={canvas}
        aria-hidden
        className={cn(
          "pointer-events-none absolute -left-[16%] -top-[16%] size-[132%] max-w-none",
          !live && "invisible",
        )}
      />
    </span>
  );
}
