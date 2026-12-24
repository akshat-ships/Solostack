"use client";
import { AccountShortcuts } from "@/features/products/preferences";
import type { Slug } from "@/features/products/catalog";

/** A chosen menu for the sample workspace. Changes stay on the page. */
export function SampleMenu({ ids, children }: { ids: Slug[]; children: React.ReactNode }) {
  return (
    <AccountShortcuts
      scope="sample-user:sample"
      initial={{ ids, revision: 1 }}
      persist={async (_scope, revision, next) => ({
        status: "saved",
        snapshot: { ids: next, revision: revision + 1 },
      })}
    >
      {children}
    </AccountShortcuts>
  );
}
