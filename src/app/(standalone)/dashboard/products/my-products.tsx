"use client";
import { useEffect } from "react";
import { ProductExplorer } from "@/features/products/explorer";
import { bundles, type Slug } from "@/features/products/catalog";
import { useBundle } from "@/features/products/preferences";
import { useProfile } from "@/features/profile/context";
import { useBundleScope, useChosen } from "@/features/products/workspace-menu";
export function MyProducts({ suggestion, preset }: { suggestion?: Slug; preset?: string }) {
  const scope = useBundleScope();
  const usual = useChosen(useProfile().profile?.persona ?? null);
  const { fresh, pending, warning, save } = useBundle(scope ?? "none");
  // Someone who picked a set on the way in shouldn't have to pick it again.
  useEffect(() => {
    const ids = bundles.find((b) => b.name === preset)?.ids;
    if (scope && fresh && !pending && !warning && ids) save(ids);
    // `save` changes on every render; the other values decide when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, fresh, pending, warning, preset]);
  return scope ? (
    <ProductExplorer key={scope} scope={scope} preset={preset} suggestion={suggestion} usual={usual} />
  ) : (
    <p>Loading workspace preferences…</p>
  );
}
