import type { ProjectStatusRow } from "@/lib/supabase/types";

export interface Stage {
  title: string;
  statuses: ProjectStatusRow[];
  /** The status a job gets when it is moved here. */
  enter: ProjectStatusRow;
}

/** The detailed statuses, grouped into the four stages shown on the board. */
export const STAGES: Stage[] = [
  {
    title: "Agreeing",
    statuses: ["lead", "planning", "proposal_sent", "contract_sent"],
    enter: "planning",
  },
  { title: "Making", statuses: ["active", "revision"], enter: "active" },
  { title: "With client", statuses: ["waiting_on_client", "review"], enter: "review" },
  { title: "Delivered", statuses: ["completed", "invoiced", "paid"], enter: "completed" },
];

export const nextStage = (status: ProjectStatusRow) => {
  const at = STAGES.findIndex((stage) => stage.statuses.includes(status));
  return at < 0 ? undefined : STAGES[at + 1];
};
