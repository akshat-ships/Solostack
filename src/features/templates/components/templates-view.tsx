"use client";

import * as React from "react";
import Link from "next/link";
import { Copy, Pause, Pencil, Play, Plus, Trash2, Wand2 } from "lucide-react";
import { FilterPills } from "@/components/shared/filter-pills";
import { PageHeader } from "@/components/shared/page-header";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { cloneTemplateRedirectAction, deleteTemplateAction, setTemplateActiveAction } from "../actions";
import type { TemplateRecord, TemplateType } from "../builtin";
import { templateTypeLabel } from "../labels";

const TYPE_OPTIONS: Array<{ value: TemplateType; label: string }> = [
  { value: "proposal", label: "Proposal" },
  { value: "contract", label: "Contract" },
  { value: "welcome_doc", label: "Welcome doc" },
];

export function TemplatesView({
  templates,
  builtins = [],
}: {
  templates: TemplateRecord[];
  builtins?: TemplateRecord[];
}) {
  const [source, setSource] = React.useState<"yours" | "starters">(
    templates.length ? "yours" : "starters",
  );
  const [kind, setKind] = React.useState<TemplateType | "all">("all");
  const list = (source === "yours" ? templates : builtins).filter(
    (template) => kind === "all" || template.templateType === kind,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Write it once"
        description="Client names, dates and amounts fill themselves in from your records."
        actions={TYPE_OPTIONS.map((option) => (
          <Button key={option.value} asChild variant="outline">
            <Link href={`/dashboard/templates/new?type=${option.value}`}>
              <Plus /> {option.label}
            </Link>
          </Button>
        ))}
      />
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <FilterPills
          label="Whose templates"
          value={source}
          onChange={setSource}
          options={[
            ["yours", "Yours"],
            ["starters", "From Stackivo"],
          ]}
        />
        <FilterPills
          label="Kind of template"
          value={kind}
          onChange={setKind}
          options={[
            ["all", "All"],
            ...TYPE_OPTIONS.map((option) => [option.value, option.label] as const),
          ]}
        />
      </div>
      {list.length === 0 && (
        <p className="rounded-2xl border bg-card p-6 text-muted-foreground">
          {source === "yours"
            ? "Nothing saved here yet. Make one above, or start from one of Stackivo’s."
            : "Stackivo has no starter of this kind yet."}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {list.map((template) =>
          source === "yours" ? (
            <TemplateLibraryCard key={template.id} template={template} />
          ) : (
            <BuiltinTemplateCard key={template.id} template={template} />
          ),
        )}
      </div>
    </div>
  );
}

/** A small drawing of the page, so each kind is easy to tell apart. */
function Thumb({ type }: { type: TemplateType }) {
  const line = "h-1.5 rounded-full bg-muted-foreground/25";
  return (
    <div aria-hidden className="mx-auto h-28 w-24 space-y-2 rounded-lg border bg-card p-2.5 shadow-lg">
      {type === "proposal" ? (
        <>
          <div className="h-6 rounded-sm bg-crew-reviewer-solid" />
          <div className={line} />
          <div className={cn(line, "w-2/3")} />
          <div className="flex gap-1.5">
            <div className="h-4 flex-1 rounded-sm bg-muted" />
            <div className="h-4 flex-1 rounded-sm bg-muted" />
          </div>
        </>
      ) : type === "welcome_doc" ? (
        <>
          <div className="h-4 w-2/3 rounded-sm bg-muted" />
          <div className="ml-auto h-6 w-3/4 rounded-sm bg-crew-ivo-solid/50" />
          <div className={line} />
          <div className={cn(line, "w-1/2")} />
        </>
      ) : (
        <>
          <div className={cn(line, "w-1/2")} />
          <div className={line} />
          <div className={line} />
          <div className={cn(line, "w-3/4")} />
          <div className="!mt-6 h-0.5 w-1/2 bg-crew-reviewer-solid" />
        </>
      )}
    </div>
  );
}

function BuiltinTemplateCard({ template }: { template: TemplateRecord }) {
  return (
    <article className="flex min-w-0 flex-col gap-1 rounded-2xl border bg-crew-reviewer-panel p-4">
      <Thumb type={template.templateType} />
      <div className="mt-4 flex items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{template.title}</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-semibold text-muted-foreground">
          {templateTypeLabel(template.templateType)}
        </span>
      </div>
      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
        {template.description ?? template.category}
      </p>
      <div className="mt-auto flex flex-col gap-3 pt-3">
        <TemplatePreview template={template} compact />
        <form action={cloneTemplateRedirectAction} className="shrink-0">
          <input type="hidden" name="sourceId" value={template.id} />
          <Button type="submit" size="sm" variant="outline" className="w-full sm:w-auto">
            <Wand2 className="h-3.5 w-3.5" /> Use as starting point
          </Button>
        </form>
      </div>
    </article>
  );
}

function TemplateLibraryCard({ template }: { template: TemplateRecord }) {
  return (
    <article className="flex h-full min-w-0 flex-col rounded-2xl border bg-crew-reviewer-panel p-4">
      <Thumb type={template.templateType} />
      <div className="mt-4 flex items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{template.title}</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-semibold text-muted-foreground">
          {templateTypeLabel(template.templateType)}
        </span>
        {!template.active ? (
          <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-micro font-semibold text-warning-strong">
            Paused
          </span>
        ) : null}
      </div>
      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
        {template.description ?? template.category}
      </p>
      <TemplatePreview template={template} />
      <div className="mt-auto flex flex-wrap gap-2 pt-3">
        <Button asChild size="sm" variant="outline">
          <Link href={`/dashboard/templates/${template.id}`}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Link>
        </Button>
        <form action={cloneTemplateRedirectAction}>
          <input type="hidden" name="sourceId" value={template.id} />
          <Button size="sm" variant="outline">
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </Button>
        </form>
        <form action={setTemplateActiveAction}>
          <input type="hidden" name="id" value={template.id} />
          <input type="hidden" name="active" value={String(!template.active)} />
          <Button size="sm" variant="outline">
            {template.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {template.active ? "Pause" : "Activate"}
          </Button>
        </form>
        <form action={deleteTemplateAction}>
          <input type="hidden" name="id" value={template.id} />
          <Button size="sm" variant="outline">
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        </form>
      </div>
    </article>
  );
}

function TemplatePreview({
  template,
  compact = false,
}: {
  template: TemplateRecord;
  compact?: boolean;
}) {
  const c = (template.content ?? {}) as Record<string, unknown>;
  const type = template.templateType;
  const blocks: Array<{ heading: string; body: string }> = [];
  const pushStr = (heading: string, v: unknown) => {
    if (typeof v === "string" && v.trim()) blocks.push({ heading, body: v });
  };
  if (type === "proposal") {
    pushStr("Scope", c.scope);
    pushStr("Deliverables", c.deliverables);
    pushStr("Timeline", c.timeline);
    pushStr("Terms", c.terms);
  } else if (type === "contract" || type === "welcome_doc") {
    if (type === "welcome_doc") pushStr("Intro", c.intro);
    const secs = (c.sections as Array<{ heading: string; body: string }> | undefined) ?? [];
    for (const s of secs) blocks.push({ heading: s.heading, body: s.body });
  } else {
    pushStr("Subject", c.subject);
    pushStr("Body", c.body);
  }
  if (blocks.length === 0) return null;
  return (
    <details className={`group min-w-0 ${compact ? "" : "mt-2"}`}>
      <summary className="cursor-pointer list-none text-xs font-medium text-primary hover:underline">
        Preview
      </summary>
      <div className="mt-2 space-y-2 border-t pt-2">
        {blocks.map((b, i) => (
          <div key={i}>
            <p className="text-xs font-semibold text-muted-foreground">{b.heading}</p>
            <p className="mt-0.5 line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-foreground/80">
              {b.body}
            </p>
          </div>
        ))}
      </div>
    </details>
  );
}
