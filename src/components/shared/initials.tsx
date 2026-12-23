import { cn } from "@/lib/utils";

const tints = [
  "bg-crew-ivo-tint text-crew-ivo-ink",
  "bg-crew-collectant-tint text-crew-collectant-ink",
  "bg-crew-reviewer-tint text-crew-reviewer-ink",
  "bg-crew-negotiator-tint text-crew-negotiator-ink",
  "bg-category-operations-tint text-category-operations",
];

/** A client's initials on a colour that stays the same everywhere. */
export function Initials({ name, className }: { name: string; className?: string }) {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  const text = ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
  const sum = [...name].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold",
        tints[sum % tints.length],
        className,
      )}
    >
      {text}
    </span>
  );
}
