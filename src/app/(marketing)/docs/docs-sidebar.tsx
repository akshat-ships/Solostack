"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface NavItem {
  id: string;
  label: string;
}

export function DocsSidebar({ items }: { items: NavItem[] }) {
  const [activeId, setActiveId] = React.useState<string>("");

  React.useEffect(() => {
    const observers: IntersectionObserver[] = [];

    // Track the topmost visible section
    const visibleSections = new Map<string, number>();

    const updateActive = () => {
      if (visibleSections.size === 0) return;
      // Pick the section with the highest intersection ratio,
      // or if tied, the one earliest in the page (lowest index)
      let bestId = "";
      let bestRatio = -1;
      let bestOrder = Infinity;

      visibleSections.forEach((ratio, id) => {
        const order = items.findIndex((item) => item.id === id);
        if (ratio > bestRatio || (ratio === bestRatio && order < bestOrder)) {
          bestRatio = ratio;
          bestOrder = order;
          bestId = id;
        }
      });

      if (bestId) setActiveId(bestId);
    };

    items.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (!el) return;

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              visibleSections.set(id, entry.intersectionRatio);
            } else {
              visibleSections.delete(id);
            }
            updateActive();
          });
        },
        {
          rootMargin: "-80px 0px -40% 0px",
          threshold: [0, 0.1, 0.5, 1],
        },
      );

      observer.observe(el);
      observers.push(observer);
    });

    return () => {
      observers.forEach((observer) => observer.disconnect());
    };
  }, [items]);

  return (
    <>
      <div className="mb-6 lg:hidden">
        <label className="grid gap-2 text-sm font-medium">
          Jump to a topic
          <select
            className="h-11 min-w-0 rounded-sm border border-input bg-card px-3 text-base"
            value={activeId}
            onChange={(event) => {
              const id = event.target.value;
              setActiveId(id);
              window.location.hash = id;
            }}
          >
            <option value="" disabled>
              Choose a section
            </option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <aside className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            On this page
          </p>
          <nav className="space-y-0.5">
            {items.map((item) => {
              const isActive = activeId === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={() => setActiveId(item.id)}
                  className={cn(
                    "flex min-h-11 items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors",
                    isActive
                      ? "bg-primary/8 font-medium text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {isActive && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />}
                  {item.label}
                </a>
              );
            })}
          </nav>
        </div>
      </aside>
    </>
  );
}
