import { cn } from "@/lib/utils";

/** One-tap filters shown above a list. */
export function FilterPills<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<readonly [value: T, title: string]>;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("-mx-1 flex max-w-full gap-2 overflow-x-auto p-1", className)}
    >
      {options.map(([key, title]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={cn(
            "min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            value === key
              ? "border-foreground bg-foreground text-background"
              : "bg-card hover:border-primary/40",
          )}
        >
          {title}
        </button>
      ))}
    </div>
  );
}
