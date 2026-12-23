import { cn } from "@/lib/utils";

// Literal paths so the offline sample can swap each one for an embedded copy.
export const crewArt = {
  "collectant-work": "/crew/collectant-work.webp",
  "collectant-ask": "/crew/collectant-ask.webp",
  "collectant-wait": "/crew/collectant-wait.webp",
  "collectant-paid": "/crew/collectant-paid.webp",
  "face-collectant": "/crew/face-collectant.webp",
  "face-ivo": "/crew/face-ivo.webp",
  "ivo-point": "/crew/ivo-point.webp",
  "ivo-cheer": "/crew/ivo-cheer.webp",
  "ivo-wave": "/crew/ivo-wave.webp",
  "ivo-think": "/crew/ivo-think.webp",
  "ivo-paper": "/crew/ivo-paper.webp",
  "face-negotiator": "/crew/face-negotiator.webp",
  "face-reviewer": "/crew/face-reviewer.webp",
  crew: "/crew/crew.webp",
  "negotiator-work": "/crew/negotiator-work.webp",
  "negotiator-done": "/crew/negotiator-done.webp",
  "reviewer-work": "/crew/reviewer-work.webp",
  "reviewer-done": "/crew/reviewer-done.webp",
} as const;
export type CrewPose = keyof typeof crewArt;

/** Decorative by default: the status is always written beside the character. */
export function Crew({
  pose,
  className,
  alt = "",
}: {
  pose: CrewPose;
  className?: string;
  alt?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small static art, also used by the offline sample
    <img
      src={crewArt[pose]}
      alt={alt}
      decoding="async"
      className={cn("shrink-0 object-contain", className)}
    />
  );
}

const tints = {
  ivo: "bg-crew-ivo-tint",
  collectant: "bg-crew-collectant-tint",
  negotiator: "bg-crew-negotiator-tint",
  reviewer: "bg-crew-reviewer-tint",
};
export function CrewFace({ who, className }: { who: keyof typeof tints; className?: string }) {
  return (
    <span className={cn("block size-10 shrink-0 overflow-hidden rounded-lg", tints[who], className)}>
      <Crew pose={`face-${who}`} className="size-full" />
    </span>
  );
}
