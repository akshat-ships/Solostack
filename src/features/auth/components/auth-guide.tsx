"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { StackivoLogo } from "@/components/brand/stackivo-logo";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";

const lines: Record<string, [CrewPose, string]> = {
  "/signup": ["ivo-wave", "Hi, I’m Ivo. First, the honest bit about your data."],
  "/login": ["ivo-cheer", "Good to see you again."],
  "/forgot-password": ["ivo-think", "It happens. I’ll email you a link."],
  "/reset-password": ["ivo-paper", "Pick a new one and you’re back in."],
  "/portal-access": ["ivo-point", "Your freelancer’s files and invoices are through here."],
};

/** Ivo's side of the sign-in pages. Always navy, like the app's menu. */
export function AuthGuide() {
  const [pose, line] = lines[usePathname()] ?? lines["/login"];
  return (
    <aside className="flex items-center gap-4 bg-sidebar px-5 py-4 text-sidebar-accent-foreground lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-start lg:justify-between lg:p-12">
      <Link href="/" aria-label="Stackivo home" className="flex min-h-11 items-center">
        <StackivoLogo iconOnly className="lg:hidden" />
        <StackivoLogo className="hidden lg:inline-flex" />
      </Link>
      <LiveCrew
        pose={pose}
        className="order-last ml-auto size-16 lg:order-none lg:mx-auto lg:h-auto lg:w-full lg:max-w-[300px]"
      />
      <p className="max-w-[320px] text-pretty font-display text-base font-bold leading-snug tracking-tight lg:text-2xl">
        {line}
      </p>
    </aside>
  );
}
