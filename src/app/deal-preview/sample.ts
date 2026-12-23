import type { RecordSet } from "@/features/deals/model";
export const on = "2026-12-20";
const offer = {
  fee: 3500000,
  scope: "Two reels, one edit each",
  usage: "Organic only",
  terms: "30 days from publication",
};
export const initial: RecordSet[] = [
  {
    id: "winter",
    entries: [
      {
        on: "2026-12-12",
        change: {
          type: "start",
          payer: "Aster House",
          name: "Winter launch",
          offer,
          source: "Campaign brief",
          opening: { due: "2026-12-10", blocker: "approval_pending" },
        },
      },
      {
        on: "2026-12-13",
        change: { type: "update", action: "authorize", source: "Agency finance contact" },
      },
      {
        on: "2026-12-16",
        change: { type: "update", action: "receipt", amount: 2000000, source: "Credit 041" },
      },
    ],
  },
  {
    id: "studio",
    entries: [
      {
        on,
        change: {
          type: "start",
          name: "Product film",
          payer: "Pine Studio",
          offer: { ...offer, fee: 2480000, scope: "One film and two cutdowns" },
          source: "Approved estimate",
          opening: { due: "2026-12-18", blocker: "unknown" },
        },
      },
      { on, change: { type: "update", action: "claim", source: "Transfer screenshot" } },
    ],
  },
  {
    id: "disputed",
    entries: [
      {
        on,
        change: {
          type: "start",
          name: "Editorial package",
          payer: "Bay Press",
          source: "Accepted brief",
          offer: { ...offer, fee: 5000000, scope: "Article, cover and three social posts" },
          opening: { due: "2026-12-11", blocker: "unknown" },
        },
      },
      {
        on,
        change: {
          type: "update",
          action: "dispute",
          amount: 500000,
          source: "Client questions the third social post",
        },
      },
    ],
  },
  {
    id: "promise",
    entries: [
      {
        on,
        change: {
          type: "start",
          name: "Campaign stills",
          payer: "Saffron Agency",
          source: "Confirmed message",
          offer: { ...offer, fee: 1200000, scope: "Twelve edited photographs" },
          opening: { due: "2026-12-15", blocker: "agency_dependency" },
        },
      },
      { on, change: { type: "update", action: "authorize", source: "Agency accounts team only" } },
      {
        on,
        change: {
          type: "update",
          action: "promise",
          amount: 1200000,
          date: "2026-12-21",
          source: "Agency confirmed payment date",
        },
      },
    ],
  },
  {
    id: "refusal",
    entries: [
      {
        on,
        change: {
          type: "start",
          name: "Launch copy",
          payer: "Northline Studio",
          source: "Fee agreed in chat",
          offer: { ...offer, fee: 500000, scope: "Five captions", terms: "On delivery", usage: "" },
          opening: { due: "2026-12-09", blocker: "unresponsive" },
        },
      },
      {
        on,
        change: {
          type: "update",
          action: "refusal",
          amount: 500000,
          source: "Payer declined the full fee in writing",
        },
      },
    ],
  },
  {
    id: "complete",
    entries: [
      {
        on: "2026-09-01",
        change: {
          type: "start",
          name: "Catalogue shoot",
          payer: "Oak Studio",
          offer: { ...offer, fee: 1800000, scope: "Ten product photographs" },
          source: "Approved quote",
          opening: { due: "2026-08-28", blocker: "unknown" },
        },
      },
      {
        on: "2026-09-01",
        change: { type: "update", action: "authorize", source: "Studio finance email" },
      },
      {
        on: "2026-09-02",
        change: { type: "update", action: "sent", minutes: 4, source: "Asked for transfer date" },
      },
      {
        on: "2026-09-14",
        change: { type: "update", action: "receipt", amount: 1200000, source: "Sample deposit A" },
      },
      {
        on: "2026-10-08",
        change: { type: "update", action: "receipt", amount: 600000, source: "Sample deposit B" },
      },
    ],
  },
  {
    id: "summer",
    entries: [
      {
        on,
        change: {
          type: "start",
          payer: "Marigold Media",
          name: "Summer campaign",
          offer,
          source: "Original brief",
        },
      },
      {
        on,
        change: {
          type: "compare",
          offer: { ...offer, usage: "12 months of paid advertising", terms: "After brand payment" },
          source: "Agency draft",
        },
      },
    ],
  },
  {
    id: "edit",
    entries: [
      {
        on,
        change: {
          type: "start",
          payer: "Studio Field",
          name: "Podcast edit",
          offer: {
            fee: 500000,
            scope: "One episode and one revision",
            usage: "",
            terms: "On delivery",
          },
          source: "Client email",
        },
      },
    ],
  },
];
