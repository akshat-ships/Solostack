import "server-only";

/**
 * Server-side reads + guards for the onboarding domain.
 *
 * Mutations live in `./actions.ts` so they can be marked `"use server"`.
 * Reads here are usable from any RSC / route handler.
 */

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";
import { getProfile } from "@/features/profile/server";
import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { loadShortcuts } from "@/features/products/shortcut-server";
import type { Slug } from "@/features/products/catalog";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";
import { businessSetupTarget, invoiceForClient } from "@/features/products/destination";
import type { BusinessProfile } from "./types";
import { ONBOARDING_BASE, pathForStep } from "./routes";

const ORG_CREATE_ROUTE = "/dashboard/organizations/new";

/**
 * Returns the authenticated user's full business profile, or null when
 * unauthenticated.
 */
export async function getBusinessProfile(): Promise<BusinessProfile | null> {
  return getProfile();
}

/**
 * Redirect to the appropriate onboarding step when the user hasn't finished.
 * Use inside the dashboard layout's RSC to enforce "no dashboard until
 * onboarded".
 */
export async function requireOnboarded(): Promise<BusinessProfile & { currentOrgId: string }> {
  const profile = await getBusinessProfile();
  if (!profile) redirect(AUTH_LOGIN_ROUTE);
  if (!profile.onboardingCompleted) {
    if (profile.onboardingStep === "business") {
      const request = await headers();
      const path = request.get("x-pathname");
      const client = request.get("x-invoice-client");
      redirect(
        businessSetupTarget(
          path === "/dashboard/invoices/new" && client ? invoiceForClient(client) : path,
        ),
      );
    }
    redirect(pathForStep(profile.onboardingStep));
  }
  return resolveWorkspace(profile);
}

// Standalone products never write business, tax or completion fields.
export async function requireProductWorkspace() {
  const profile = await getBusinessProfile();
  if (!profile) redirect(AUTH_LOGIN_ROUTE);
  return resolveWorkspace(profile);
}

/**
 * Home opens as soon as someone has picked a product. Before that, ask what
 * would help first. Returns their chosen products, or null for a usual menu.
 */
export async function requireHome(): Promise<Slug[] | null> {
  const { currentOrgId, ...profile } = await requireProductWorkspace();
  const [shortcuts, role] = await Promise.all([
    currentOrgId ? loadShortcuts(profile.userId, currentOrgId) : null,
    getCurrentOrgRole(),
  ]);
  const guest = !!role && role !== "owner";
  if (!profile.onboardingCompleted && !guest) {
    if (profile.onboardingStep !== "business") redirect(pathForStep(profile.onboardingStep));
    // A failed read is not an empty menu, so only a confirmed blank goes back.
    if (shortcuts && !shortcuts.ids?.length) redirect(ONBOARDING_BASE);
  }
  return shortcuts?.ids ?? (guest || !shortcuts ? null : []);
}

async function resolveWorkspace(profile: BusinessProfile) {
  let currentOrgId = await getCurrentOrganizationId();
  if (!currentOrgId) {
    // No workspace (the signup trigger failed — see 0115). A solo freelancer
    // must never be sent to "Create organization for your team": create
    // their personal workspace quietly and carry on.
    const { data } = await asOrgClient(getAdminSupabase()).rpc("ensure_personal_organization", {
      p_user_id: profile.userId,
    });
    currentOrgId = typeof data === "string" ? data : null;
  }
  if (!currentOrgId && !profile.onboardingCompleted) {
    throw new Error("Unable to open your workspace. Please try again.");
  }
  if (!currentOrgId) {
    // Still nothing (database unavailable): last resort, let them create one —
    // but never redirect the create page to itself (same layout → loop).
    const pathname = (await headers()).get("x-pathname") ?? "";
    if (!pathname.startsWith(ORG_CREATE_ROUTE)) {
      redirect(ORG_CREATE_ROUTE);
    }
  }

  return { ...profile, currentOrgId: currentOrgId ?? "" };
}

/**
 * Counterpart used inside the onboarding layout: if the user is already
 * onboarded we send them to the dashboard. Otherwise we make sure their URL
 * matches the persisted current step (resume capability).
 */
export async function requireMidOnboarding(currentPathname: string): Promise<BusinessProfile> {
  const cookieStore = await cookies();
  const portalReturnTo = cookieStore.get("stackivo_portal_return_to")?.value;
  if (portalReturnTo?.startsWith("/portal")) {
    redirect(portalReturnTo);
  }

  const profile = await getBusinessProfile();
  if (!profile) redirect(AUTH_LOGIN_ROUTE);
  if (profile.onboardingCompleted) redirect("/dashboard");

  const expected = pathForStep(profile.onboardingStep);
  // Allow the index `/onboarding` page to redirect itself; otherwise force
  // the user back to the step they're actually on.
  if (currentPathname === ONBOARDING_BASE || currentPathname.startsWith(`${ONBOARDING_BASE}/`)) {
    if (currentPathname !== expected && currentPathname !== ONBOARDING_BASE) {
      redirect(expected);
    }
  }
  return profile;
}
