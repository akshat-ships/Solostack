"use client";
import { useSyncExternalStore } from "react";
import { dealHash, selectedView } from "./navigation";

const changed = "stackivo:deal-view";

function subscribe(onChange: () => void) {
  const events = ["hashchange", "popstate", changed];
  for (const event of events) window.addEventListener(event, onChange);
  return () => {
    for (const event of events) window.removeEventListener(event, onChange);
  };
}
const view = () => window.location.hash;
const serverView = () => "";

export function navigateDeal(next: string, replace = false) {
  const url = new URL(window.location.href);
  const hash = dealHash(next);
  // A client deep link is an entry point for new work only. A reload after
  // saving must never re-open its empty intake form.
  const linked = url.searchParams.has("client");
  if (linked) url.searchParams.delete("client");
  if (!linked && url.hash === hash) return;
  url.hash = hash;
  const method = replace || linked ? "replaceState" : "pushState";
  window.history[method](null, "", url.href);
  window.dispatchEvent(new Event(changed));
}

export function useDealHash() {
  return useSyncExternalStore(subscribe, view, serverView);
}

export function useDealNavigation(
  records: readonly { id: string }[],
  linked: boolean,
  imports: boolean,
) {
  const hash = useDealHash();
  // The server-rendered client remains available as a prop until the next
  // request, even after replaceState has consumed that entry point.
  const client = useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).has("client"),
    () => linked,
  );
  return selectedView(hash, records, linked && client, imports);
}
