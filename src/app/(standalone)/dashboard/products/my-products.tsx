"use client";
import { ProductExplorer } from "@/features/products/explorer";
import type { Slug } from "@/features/products/catalog";
import { useBundleScope } from "@/features/products/workspace-menu";
export function MyProducts({ suggestion, preset }: { suggestion?: Slug; preset?: string }) {
  const scope = useBundleScope();
  return scope ? (
    <ProductExplorer key={scope} scope={scope} preset={preset} suggestion={suggestion} />
  ) : (
    <p>Loading workspace preferences…</p>
  );
}
