import "server-only";
import { requireUser } from "@/features/auth/server";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { getServerSupabase } from "@/lib/supabase/server";
import { invoiceAccess } from "./access";

// Check at mutation time too. A stale tab can outlive a membership change.
// Invoice reads and writes below this guard remain scoped by the database.
export async function invoiceWriter() {
  const user = await requireUser();
  const db = await getServerSupabase();
  const [role, profile] = await Promise.all([
    getCurrentOrgRole(),
    db.from("user_profiles").select("onboarding_completed").eq("id", user.id).maybeSingle(),
  ]);
  const ready = (profile.data as { onboarding_completed: boolean } | null)?.onboarding_completed;
  const access = invoiceAccess(role, !profile.error && ready === true);
  if (access === "read")
    return { ok: false, error: "You can’t change invoices in this workspace." } as const;
  if (profile.error || !profile.data)
    return { ok: false, error: "Couldn’t verify your business details. Try again." } as const;
  if (access === "setup")
    return { ok: false, error: "Finish business setup before changing invoices." } as const;
  return { ok: true, user } as const;
}
