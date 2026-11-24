import "server-only";

import { getAdminSupabase as getBaseAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";

/**
 * Org billing model
 * -----------------
 * An organization's plan is its OWNER's subscription (`subscriptions` has one
 * row per user: `user_id NOT NULL UNIQUE`). Personal orgs therefore behave
 * exactly as before, and every member of a team org gets the owner's plan.
 * The same rule lives in SQL as `public.workspace_subscription()` (0102),
 * which drives the plan gates. Upgrading/cancelling goes through the owner's
 * normal billing flow.
 *
 * Transferring ownership moves the org onto the NEW owner's plan.
 *
 * This module is server-only (it was previously `"use server"`, which exposed
 * the lookup as a public server action for any org id).
 */

export interface OrgSubscription {
  id: string;
  organization_id: string;
  plan: "free" | "pro" | "business" | "enterprise";
  status: "active" | "trialing" | "past_due" | "canceled" | "paused";
  trial_ends_at: string | null;
  current_period_end: string | null;
  razorpay_subscription_id: string | null;
  razorpay_customer_id: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * The subscription that governs `orgId` (its owner's).
 *
 * CALLER MUST VERIFY ACCESS FIRST (e.g. `requireOrgAccess`). The owner's row
 * is read with the service role because members can't read another user's
 * subscription under RLS.
 */
export async function getOrgSubscription(orgId: string): Promise<OrgSubscription | null> {
  const admin = asOrgClient(getBaseAdminSupabase());
  const { data: org } = await admin
    .from("organizations")
    .select("owner_user_id")
    .eq("id", orgId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!org) return null;

  const { data: sub } = await admin
    .from("subscriptions")
    .select("*")
    .eq("user_id", org.owner_user_id)
    .maybeSingle();
  if (!sub) return null;

  return { ...(sub as unknown as OrgSubscription), organization_id: orgId };
}
