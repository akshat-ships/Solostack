// Only opaque record IDs and view names go in the fragment. A fragment never
// selects an actor or organisation, and can only open an already loaded record.
const pages = [
  "cases",
  "today",
  "waiting",
  "settled",
  "outcomes",
  "limits",
  "terms",
  "products",
  "rates",
  "watch",
];
export function selectedView(
  hash: string,
  records: readonly { id: string }[],
  linked: boolean,
  imports: boolean,
) {
  if (!hash) return linked ? "linked" : "";
  if (pages.includes(hash.slice(1)) && hash.startsWith("#")) return hash.slice(1);
  if (hash === "#add") return "new";
  if (hash === "#import") return imports ? "import" : "";
  const match = /^#(deal|repeat)\/([a-zA-Z0-9-]+)$/.exec(hash);
  if (!match || !records.some((row) => row.id === match[2])) return "";
  return match[1] === "repeat" ? "repeat:" + match[2] : match[2];
}
export function dealHash(view: string) {
  if (!view) return "";
  if (pages.includes(view)) return "#" + view;
  if (view === "new") return "#add";
  if (view === "import") return "#import";
  return view.startsWith("repeat:") ? "#repeat/" + view.slice(7) : "#deal/" + view;
}

// A saved change can move a deal into a different tool. Opening a revision
// or starting tracking should land on the result even from another workspace.
export function dealTool(
  mode: import("./sections").DeskMode | undefined,
  deal: Pick<import("./model").Deal, "recovery" | "draft" | "confirmed">,
  /** Just opened from the list, so nothing has been saved to move it on. */
  opened = false,
) {
  if (deal.recovery) return "collectant";
  // Someone who opens a revised offer in Negotiator wants to price it.
  if (opened && mode === "negotiator" && deal.draft) return "negotiator";
  if (deal.draft || mode === "reviewer") return "reviewer";
  if (deal.confirmed) return "collectant";
  return "negotiator";
}
