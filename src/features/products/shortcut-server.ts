import "server-only";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/features/auth/server";
import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { isSelection, validRevision, parseSnapshot, type SaveResult } from "./shortcut-state";

export async function loadShortcuts(actor_id: string, organization_id: string) {
  try {
    const db = asOrgClient(await getServerSupabase());
    const { data, error } = await db
      .from("product_shortcuts")
      .select("product_ids,revision")
      .match({ actor_id, organization_id })
      .maybeSingle();
    return error ? null : parseSnapshot(data);
  } catch {
    // A missing migration or unavailable database must not block the workspace.
    return null;
  }
}

export async function saveShortcuts(
  scope: string,
  expected: number,
  ids: unknown,
): Promise<SaveResult> {
  "use server";
  const unavailable = { status: "unavailable" } as const;
  if (!validRevision(expected) || !isSelection(ids)) return unavailable;
  try {
    const [user, organization_id, role] = await Promise.all([
      getCurrentUser(),
      getCurrentOrganizationId(),
      getCurrentOrgRole(),
    ]);
    if (
      !user ||
      !organization_id ||
      !role ||
      role === "accountant" ||
      scope !== user.id + ":" + organization_id
    )
      return unavailable;
    const owner = { organization_id, actor_id: user.id };
    const table = asOrgClient(await getServerSupabase()).from("product_shortcuts");
    // Compare and swap. Never upsert over another tab's first selection.
    const write =
      expected === 0
        ? table.insert({ ...owner, product_ids: ids })
        : table
            .update({ product_ids: ids, revision: expected + 1 })
            .match({ ...owner, revision: expected });
    const { data, error } = await write.select("product_ids,revision").maybeSingle();
    if (error) return error.code === "23505" ? { status: "conflict" } : unavailable;
    if (!data) return { status: "conflict" };
    const snapshot = parseSnapshot(data);
    if (
      !snapshot ||
      snapshot.revision !== expected + 1 ||
      JSON.stringify(ids) !== JSON.stringify(snapshot.ids)
    )
      return unavailable;
    revalidatePath("/dashboard", "layout");
    return { status: "saved", snapshot };
  } catch {
    return unavailable;
  }
}
