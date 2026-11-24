import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { env } from "@/config/env";
import type { Database } from "@/lib/supabase/types";
import { asOrgClient } from "@/lib/supabase/org-client";

/** Cookie holding the org the user last switched to (not trusted on its own). */
export const ORG_COOKIE = "stackivo_current_org_id";

/**
 * Resolve the active organization for this request.
 *
 * The cookie is only a *request*: `public.my_active_org` (0102) returns it if
 * the user is an active member, otherwise the user's personal org. RLS and the
 * insert trigger use the same resolver, so the app and the database always
 * agree on which org is active.
 *
 * Uses its own cookie-bound client (not `getServerSupabase`, which depends on
 * this function) and runs as the signed-in user — the service-role client has
 * no session and cannot tell who the user is.
 *
 * Memoised per request with React `cache`.
 */
export const getCurrentOrganizationId = cache(async (): Promise<string | null> => {
  const cookieStore = await cookies();
  const requested = cookieStore.get(ORG_COOKIE)?.value ?? null;

  const supabase = createServerClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options as CookieOptions);
          }
        } catch {
          // RSC read-only cookie store — safe to ignore.
        }
      },
    },
  });

  const { data, error } = await asOrgClient(supabase).rpc("my_active_org", {
    p_requested: isUuid(requested) ? requested : null,
  });
  if (error || typeof data !== "string") return null;
  return data;
});

/**
 * Verify the user has an active organization and return its ID.
 */
export async function requireOrganization(): Promise<string> {
  const orgId = await getCurrentOrganizationId();
  if (!orgId) throw new Error("NO_ORGANIZATION");
  return orgId;
}

/**
 * Set the current organization cookie (call from a server action or route
 * handler when the user switches orgs). Membership is re-validated on every
 * request, so a stale or forged value just falls back to the personal org.
 */
export async function setCurrentOrganizationId(orgId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ORG_COOKIE, orgId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

function isUuid(value: string | null): value is string {
  return (
    !!value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}
