import * as React from "react";
import type { Metadata } from "next";
import {
  SettingsNavDesktop,
  SettingsNavMobile,
} from "@/features/settings/components/settings-nav";

import { siteConfig } from "@/config/site";

// A plain-string title here would drop the root "%s · Stackivo" template for
// every settings page below it, so re-declare it.
export const metadata: Metadata = {
  title: { default: "Settings", template: `%s · ${siteConfig.name}` },
};

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <SettingsNavMobile />

      <div className="flex items-start gap-5">
        <SettingsNavDesktop />
        <div className="min-w-0 flex-1 space-y-5 pb-16">{children}</div>
      </div>
    </div>
  );
}
