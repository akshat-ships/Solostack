"use client";
import { createContext } from "react";
import type { Plan, SavedPlan } from "./case-plan";
import type { Deal } from "./model";
import type { AskId } from "./autopilot";
import type { Plans } from "./plan-store";
import type { RunSettings } from "./run-store";

/** What the creator shares to show the claim is real. It is checked once and not kept. */
export type Proof = { text: string; images: string[] };

/** Plans for the cases on screen. Null when they can't be stored, and then none are offered. */
export const PlanDesk = createContext<null | {
  plans: Plans;
  /** The sample sends nothing anywhere, so it says so. */
  demo: boolean;
  make: (deal: Deal, chat: string) => Promise<Plan>;
  save: (deal: Deal, plan: Plan, status: SavedPlan["status"]) => Promise<void>;
  /** Automatic emails. Null until they are switched on for the site, and then none are offered. */
  runs: null | {
    start: (deal: Deal, settings: RunSettings, proof: Proof) => Promise<void>;
    stop: (deal: Deal) => Promise<void>;
    answer: (deal: Deal, id: AskId, text: string) => Promise<void>;
  };
}>(null);

/**
 * The chat someone just gave for a new case, so the plan can use it without asking twice.
 * It stays in this page's memory only and is gone on reload.
 */
let recent = { key: "", text: "" };
const keyFor = (payer: string, name: string) => JSON.stringify([payer.trim(), name.trim()]);
export function keepChat(payer: string, name: string, text: string) {
  recent = { key: keyFor(payer, name), text };
}
export const recentChat = (d: Deal) => (recent.key === keyFor(d.payer, d.name) ? recent.text : "");
