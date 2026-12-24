import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { clientThemeVars } from "../client-theme";

/**
 * Everything a freelancer's client sees sits in this shell: the freelancer's
 * name, logo and colour up top, the document, and one quiet line at the end.
 * No app navigation and no Stackivo characters, because this page is the
 * freelancer talking to their client.
 */
export function ClientShell({
  senderName,
  logoUrl,
  accent,
  aside,
  narrow = false,
  whiteLabel = false,
  children,
}: {
  senderName: string;
  logoUrl?: string | null;
  accent?: string | null;
  /** Short text on the right of the header, such as who it is for. */
  aside?: React.ReactNode;
  narrow?: boolean;
  whiteLabel?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className="doc-light-theme client-theme min-h-svh bg-background text-foreground antialiased"
      style={clientThemeVars(accent)}
    >
      <div
        className={cn(
          "mx-auto flex min-h-svh w-full flex-col px-4 sm:px-6",
          narrow ? "max-w-2xl" : "max-w-6xl",
        )}
      >
        <header className="flex items-center justify-between gap-4 py-5">
          <div className="flex min-w-0 items-center gap-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt=""
                className="h-10 w-10 shrink-0 rounded-lg border bg-card object-contain p-0.5"
              />
            ) : (
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
              >
                {senderName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="truncate text-lg font-bold tracking-tight">{senderName}</span>
          </div>
          {aside ? <p className="shrink-0 text-right text-muted-foreground">{aside}</p> : null}
        </header>
        <main className="flex-1 pb-12 pt-4 sm:pt-8">{children}</main>
        <footer className="border-t py-5 text-sm text-muted-foreground">
          {whiteLabel ? (
            <>Sent by {senderName}</>
          ) : (
            <>
              Sent with{" "}
              <Link href="/" className="font-medium underline-offset-2 hover:underline">
                Stackivo
              </Link>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

/** A white panel on a client page. */
export function ClientCard({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("rounded-2xl border bg-card p-5 sm:p-8", className)} {...props} />;
}
