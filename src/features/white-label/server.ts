import "server-only";

import { cache } from "react";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { SubscriptionRow } from "@/lib/supabase/types";
import { planAllowsWhiteLabel } from "./plan";

/**
 * Is this document's workspace white-labelled? (Track 3)
 *
 * Plans belong to the organization owner (0102), so a team member's
 * invoice follows the team's plan, not the member's personal one. Fails
 * closed: any error shows the normal Stackivo attribution.
 */
export const resolveWhiteLabel = cache(async (userId: string | null | undefined, organizationId?: string | null): Promise<boolean> => {
  try {
    const admin = getAdminSupabase();
    let ownerId = userId ?? null;
    if (organizationId) {
      const { data } = await admin
        .from("organizations")
        .select("owner_user_id, deleted_at")
        .eq("id", organizationId)
        .maybeSingle();
      const org = data as { owner_user_id: string; deleted_at: string | null } | null;
      if (org && !org.deleted_at) ownerId = org.owner_user_id;
    }
    if (!ownerId) return false;
    const { data: subRow } = await admin.from("subscriptions").select("*").eq("user_id", ownerId).maybeSingle();
    const row = subRow as SubscriptionRow | null;
    return planAllowsWhiteLabel(
      row
        ? {
            userId: row.user_id,
            plan: row.plan,
            status: row.status,
            trialEndsAt: row.trial_ends_at,
            currentPeriodEnd: row.current_period_end,
            razorpaySubscriptionId: row.razorpay_subscription_id,
          }
        : null,
    );
  } catch {
    return false;
  }
});
