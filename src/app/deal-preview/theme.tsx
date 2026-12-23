"use client";
import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun, Monitor } from "lucide-react";
const subscribe = () => () => {};
export function PreviewTheme() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return (
    <div className="flex rounded-lg border bg-background p-0.5" aria-label="Appearance" role="group">
      {(
        [
          ["light", Sun],
          ["dark", Moon],
          ["system", Monitor],
        ] as const
      ).map(([mode, Icon]) => (
        <button
          type="button"
          className="grid size-11 place-items-center rounded-sm text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-info-strong aria-pressed:shadow-sm"
          key={mode}
          title={mode}
          aria-label={mode}
          aria-pressed={mounted && theme === mode}
          onClick={() => setTheme(mode)}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}
