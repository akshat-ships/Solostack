"use client";

import * as React from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";

interface SettingsSectionProps {
  title: string;
  description?: string;
  /** Render an inline header action (e.g. a small "Manage" button). */
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /**
   * When `onSave` is provided, renders a sticky-ish footer with Cancel + Save
   * buttons. Most pages just wire this up to a toast placeholder.
   */
  onSave?: () => void;
  onCancel?: () => void;
  saveLabel?: string;
  isDirty?: boolean;
  isSubmitting?: boolean;
  /** Render a danger accent along the top — used by the Delete account card. */
  tone?: "default" | "danger";
  /** Optional badge rendered next to the title — e.g. "Coming soon". */
  badge?: string;
}

/**
 * Reusable Settings section card. Consistent typography + spacing across every
 * page of the Settings module. Keep body content lean — this component owns
 * the chrome (border, header, optional footer).
 */
export function SettingsSection({
  title,
  description,
  headerAction,
  children,
  className,
  onSave,
  onCancel,
  saveLabel = "Save changes",
  isDirty,
  isSubmitting,
  tone = "default",
  badge,
}: SettingsSectionProps) {
  return (
    <Card
      className={cn(
        "overflow-hidden",
        tone === "danger" && "border-t-2 border-t-destructive",
        className,
      )}
    >
      <header className="flex items-start justify-between gap-4 px-6 pt-5">
        <div className="min-w-0">
          <h3
            className={cn(
              "font-display text-lg font-bold tracking-tight",
              tone === "danger" && "text-destructive",
            )}
          >
            {title}
            {badge && (
              <Badge variant="secondary" className="ml-2 align-middle text-xs">
                {badge}
              </Badge>
            )}
          </h3>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </header>

      <div className="space-y-5 px-6 pb-6 pt-4">{children}</div>

      {onSave && (
        <footer className="flex items-center justify-end gap-2 border-t bg-muted/30 px-6 py-3">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={isSubmitting}>
              Cancel
            </Button>
          )}
          <Button type="button" size="sm" onClick={onSave} disabled={isSubmitting || isDirty === false}>
            {isSubmitting ? "Saving…" : saveLabel}
          </Button>
        </footer>
      )}
    </Card>
  );
}

/**
 * A single form row inside a settings section. Keeps label + input + help text
 * aligned across the module.
 */
export function SettingsField({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-semibold text-muted-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-micro text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * A labelled toggle row used throughout Notifications + Appearance. Keeps the
 * switch right-aligned with a consistent label/description stack on the left.
 */
export function SettingsToggleRow({
  label,
  description,
  children,
  className,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 border-b py-4 last:border-b-0 last:pb-0 first:pt-0",
        className,
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium">{label}</p>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <div className="mt-0.5 shrink-0">{children}</div>
    </div>
  );
}

/** Convenience: the default placeholder "Save" handler used by most stubs. */
export function useStubSaveHandler(entity: string) {
  return React.useCallback(() => {
    toast.success(`${entity} saved`);
  }, [entity]);
}

/**
 * The card at the top of every Settings page: what the page is for, with a
 * character beside it.
 */
export function SettingsPageHeader({
  title,
  description,
  pose = "ivo-paper",
}: {
  title: string;
  description: string;
  pose?: CrewPose;
}) {
  return (
    <div className="flex items-center justify-between gap-6 rounded-2xl border bg-card px-6 py-5 sm:px-8">
      <div className="min-w-0 space-y-1.5">
        <h1 className="page-title text-balance">{title}</h1>
        <p className="max-w-lg text-pretty text-muted-foreground">{description}</p>
      </div>
      <LiveCrew pose={pose} className={cn("hidden h-28 sm:block", pose === "crew" ? "w-52" : "w-32")} />
    </div>
  );
}
