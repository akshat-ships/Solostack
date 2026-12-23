"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ProjectStatusRow } from "@/lib/supabase/types";
import type { ProjectRecord } from "../server";
import { changeProjectStatusAction } from "../actions";
import { nextStage, STAGES, type Stage } from "../stages";
import { ProjectStatusChip } from "./project-status-chip";

const bands = [
  "bg-crew-negotiator-tint",
  "bg-crew-ivo-tint",
  "bg-crew-collectant-tint",
  "bg-crew-reviewer-tint",
  "bg-muted",
];

const due = (iso: string | null) =>
  iso
    ? "Due " +
      new Date(iso.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : "No due date";

export function StageBoard({
  projects,
  clientNameById,
}: {
  projects: ProjectRecord[];
  clientNameById: Map<string, string>;
}) {
  const router = useRouter();
  const [moving, setMoving] = React.useState<string>();
  const [, startTransition] = React.useTransition();
  const held: Stage = { title: "On hold", statuses: ["on_hold"], enter: "on_hold" };
  const columns = projects.some((p) => p.status === "on_hold") ? [...STAGES, held] : STAGES;

  function move(id: string, status: ProjectStatusRow, title: string) {
    setMoving(id);
    startTransition(async () => {
      const result = await changeProjectStatusAction({ id, status });
      setMoving(undefined);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Moved to ${title}`);
      router.refresh();
    });
  }

  return (
    <div
      className={
        columns.length > 4
          ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
          : "grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      }
    >
      {columns.map((stage, index) => {
        const jobs = projects.filter((p) => stage.statuses.includes(p.status));
        return (
          <section key={stage.title} className="min-w-0 rounded-2xl border bg-card/50 p-3">
            <h2 className="flex justify-between px-1 pb-3 pt-1 font-semibold">
              {stage.title}
              <span className="figure text-sm text-muted-foreground">{jobs.length}</span>
            </h2>
            {jobs.length === 0 && (
              <p className="px-1 pb-3 text-sm text-muted-foreground">Nothing here yet.</p>
            )}
            <ul className="space-y-3">
              {jobs.map((job) => {
                const next = nextStage(job.status);
                return (
                  <li key={job.id} className="overflow-hidden rounded-2xl border bg-card">
                    <div aria-hidden className={`h-2.5 ${bands[index]}`} />
                    <div className="space-y-3 p-4">
                      <div>
                        <Link
                          href={`/dashboard/projects/${job.id}`}
                          className="font-semibold hover:underline"
                        >
                          {job.name}
                        </Link>
                        <p className="text-sm text-muted-foreground">
                          {(job.clientId && clientNameById.get(job.clientId)) || "No client"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                        <ProjectStatusChip projectId={job.id} status={job.status} size="sm" />
                        {due(job.dueDate)}
                      </div>
                      {next && (
                        <Button
                          variant="secondary"
                          className="w-full bg-category-operations-tint text-category-operations hover:bg-category-operations-tint/70"
                          disabled={moving === job.id}
                          onClick={() => move(job.id, next.enter, next.title)}
                        >
                          Move to {next.title}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
