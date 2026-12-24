"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, BookTemplate, FileText } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import type { TemplateRecord } from "@/features/templates/builtin";
import { createProposalFromTemplateRedirectAction } from "../actions";

interface ProposalTemplateStartViewProps {
  templates: TemplateRecord[];
  /** Set when the proposal was started from a client. */
  clientId?: string;
  clients?: Array<{ id: string; name: string; email: string | null; currency: string }>;
  projects?: Array<{ id: string; name: string; clientId: string | null }>;
}

const BLANK_TEMPLATE_ID = "blank";

/**
 * "New proposal" starting point. Pick blank or a template and land straight in
 * the builder — client, pricing, and next steps are set there. No draft-setup
 * step; each card creates the draft and redirects.
 */
export function ProposalTemplateStartView({
  templates,
  clientId,
  clients = [],
}: ProposalTemplateStartViewProps) {
  const personalTemplates = templates.filter((template) => !template.isSystem);
  const client = clients.find((c) => c.id === clientId);
  const builtinTemplates = templates.filter((template) => template.isSystem);

  return (
    <div className="space-y-6">
      <PageHeader
        title="New proposal"
        description={
          client
            ? `For ${client.name}. Pick a starting point, then set the price and next steps.`
            : "Pick a starting point. You’ll set the client, price and next steps after this."
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/proposals">
              <ArrowLeft className="h-4 w-4" /> Proposals
            </Link>
          </Button>
        }
      />

      <Section label="Start fresh">
        <StartCard
          client={client}
          templateId={BLANK_TEMPLATE_ID}
          titleValue="Untitled proposal"
          title="Blank proposal"
          description="Start with clean sections and add your own package, scope, and terms."
          badge="Flexible"
          icon={FileText}
        />
      </Section>

      {personalTemplates.length > 0 ? (
        <Section label="Your templates">
          {personalTemplates.map((template) => (
            <StartCard
              client={client}
              key={template.id}
              templateId={template.id}
              titleValue={template.title}
              title={template.title}
              description={template.description ?? template.category}
              badge="Saved"
            />
          ))}
        </Section>
      ) : null}

      {builtinTemplates.length > 0 ? (
        <Section label="Starter templates">
          {builtinTemplates.map((template) => (
            <StartCard
              client={client}
              key={template.id}
              templateId={template.id}
              titleValue={template.title}
              title={template.title}
              description={template.description ?? template.category}
              badge="Built-in"
            />
          ))}
        </Section>
      ) : null}
    </div>
  );
}

function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-muted-foreground">
        {label}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  );
}

function StartCard({
  client,
  templateId,
  titleValue,
  title,
  description,
  badge,
  icon: Icon = BookTemplate,
}: {
  client?: { id: string; currency: string };
  templateId: string;
  titleValue: string;
  title: string;
  description: string;
  badge: string;
  icon?: typeof BookTemplate;
}) {
  return (
    <form action={createProposalFromTemplateRedirectAction} className="h-full">
      <input type="hidden" name="templateId" value={templateId} />
      <input type="hidden" name="title" value={titleValue} />
      <input type="hidden" name="currency" value={client?.currency ?? "INR"} />
      {client ? <input type="hidden" name="clientId" value={client.id} /> : null}
      <button
        type="submit"
        className="group flex h-full w-full flex-col rounded-2xl border bg-card p-5 text-left transition hover:border-primary/40 hover:shadow-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border bg-background text-primary">
            <Icon className="h-5 w-5" />
          </div>
          <span className="rounded-full border bg-background px-2 py-0.5 text-micro font-semibold text-muted-foreground">
            {badge}
          </span>
        </div>
        <h3 className="mt-4 text-base font-semibold">{title}</h3>
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      </button>
    </form>
  );
}
