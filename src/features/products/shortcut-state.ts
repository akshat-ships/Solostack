import { currentSlugs, products, lookup, type Slug } from "./catalog";

export type Shortcuts = Slug[] | null;
export type ShortcutSnapshot = { ids: Shortcuts; revision: number };
export type SaveResult =
  { status: "saved"; snapshot: ShortcutSnapshot } | { status: "conflict" | "unavailable" };

export function isSelection(value: unknown): value is Shortcuts {
  return (
    value === null ||
    (Array.isArray(value) &&
      value.length <= products.length &&
      new Set(value).size === value.length &&
      value.every((id) => typeof id === "string" && lookup(id) !== undefined))
  );
}

export function validRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value < 2147483647;
}

export function parseSnapshot(
  row: { product_ids: unknown; revision: unknown } | null,
): ShortcutSnapshot | null {
  if (!row) return { ids: null, revision: 0 };
  const ids = Array.isArray(row.product_ids) ? currentSlugs(row.product_ids) : row.product_ids;
  if (!isSelection(ids) || !validRevision(row.revision) || !row.revision) return null;
  return { ids, revision: row.revision };
}
