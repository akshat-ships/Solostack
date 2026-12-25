import { replay, type Entry } from "../model";
import type { ClaimCase } from "./claims";

const today = "2026-12-25";
/** One made-up claim as a case in the app. */
export const claimDeal = (c: ClaimCase) =>
  replay({
    id: c.id,
    entries: [
      {
        on: today,
        change: {
          type: "start",
          payer: c.payer,
          name: c.work,
          source: "Chat",
          offer: { fee: c.amount * 100, scope: c.work, usage: "", terms: "" },
          opening: { due: "2026-11-20", blocker: "unknown" },
        },
      } as Entry,
    ],
  });
