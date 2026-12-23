"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { SETTINGS_NAV_GROUPS, ALL_SETTINGS_ITEMS } from "../constants";
import { useRouter } from "next/navigation";

/**
 * Left-rail Settings navigation. Shown on `lg+` only; paired with
 * `SettingsNavMobile` which renders a native-feeling dropdown on smaller screens.
 */
export function SettingsNavDesktop() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Settings"
      className="sticky top-20 hidden w-60 shrink-0 space-y-4 rounded-2xl border bg-card p-3 lg:block"
    >
      {SETTINGS_NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-1 px-3 pt-1 text-sm font-medium text-muted-foreground">{group.label}</p>
          <div className="flex flex-col">
            {group.items.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold transition-colors",
                    active ? "bg-info-subtle text-info-strong" : "hover:bg-muted",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/**
 * Mobile settings nav — a native-feeling Select that routes on change.
 * Hidden on `lg+` where the desktop rail takes over.
 */
export function SettingsNavMobile() {
  const pathname = usePathname();
  const router = useRouter();
  const current =
    ALL_SETTINGS_ITEMS.find((i) => i.href === pathname)?.href ?? ALL_SETTINGS_ITEMS[0].href;

  return (
    <div className="lg:hidden">
      <Select value={current} onValueChange={(v) => router.push(v)}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SETTINGS_NAV_GROUPS.map((group) => (
            <React.Fragment key={group.label}>
              <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                {group.label}
              </div>
              {group.items.map((item) => (
                <SelectItem key={item.href} value={item.href}>
                  {item.label}
                </SelectItem>
              ))}
            </React.Fragment>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
