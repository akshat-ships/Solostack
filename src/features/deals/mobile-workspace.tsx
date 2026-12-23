"use client";
import {
  ClipboardList,
  Files,
  HandCoins,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  Plus,
  type LucideIcon,
} from "lucide-react";
import type { DeskMode } from "./sections";

type Tab = { view: string; title: string; icon: LucideIcon };
const products = { view: "products", title: "Products", icon: LayoutGrid };
const menu = { view: "menu", title: "Menu", icon: Menu };
const recovery: Tab[] = [
  { view: "", title: "Overview", icon: LayoutDashboard },
  { view: "cases", title: "Cases", icon: ClipboardList },
  { view: "add", title: "Track", icon: Plus },
  { view: "today", title: "Today", icon: Inbox },
  menu,
];
const offers: Tab[] = [
  { view: "", title: "Offers", icon: Files },
  { view: "cases", title: "All deals", icon: ClipboardList },
  { view: "add", title: "New", icon: Plus },
  products,
  menu,
];
const library: Tab[] = [{ view: "collectant", title: "Collectant", icon: HandCoins }, products, menu];

// Shared with the offline desk. The host decides how to navigate between
// workspaces, so the sample never opens a signed-in page.
export function MobileWorkspace({
  mode,
  view,
  go,
}: {
  mode: DeskMode | "products";
  view: string;
  go: (target: string) => void;
}) {
  const tabs = mode === "products" ? library : mode === "collectant" ? recovery : offers;
  return (
    <nav
      aria-label="Workspace shortcuts"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-card px-1 pb-[env(safe-area-inset-bottom,0px)] md:hidden"
    >
      {tabs.map(({ view: target, title, icon: Icon }) => (
        <button
          type="button"
          key={target}
          onClick={() => go(target)}
          aria-current={view === target ? "page" : undefined}
          className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 border-t-2 border-transparent text-xs font-medium text-muted-foreground aria-[current=page]:border-primary aria-[current=page]:text-info-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {target === "add" ? (
            <span className="grid h-7 w-11 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Icon className="size-5" />
            </span>
          ) : (
            <Icon className="size-5" />
          )}
          {title}
        </button>
      ))}
    </nav>
  );
}
