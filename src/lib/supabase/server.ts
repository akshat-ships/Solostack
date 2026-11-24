/**
 * Server-side Supabase client.
 *
 * Use inside:
 *   - Server Components (RSC)
 *   - Route Handlers (`app/**\/route.ts`)
 *   - Server Actions (`"use server"`)
 *
 * This client reads/writes auth cookies so the user's session is available
 * on the server. All queries run as the authenticated user (subject to RLS).
 */

import "server-only";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { env } from "@/config/env";
import type { Database } from "./types";
import { getCurrentOrganizationId } from "@/features/organizations/server-context";

/**
 * Build a request-scoped Supabase client bound to the current cookie store.
 * Sends the active organization in the `x-organization-id` header; Postgres
 * reads it via `public.current_org_id()` (0102), which re-validates
 * membership, and uses it for RLS scoping and the org insert trigger.
 *
 * Usage:
 * ```ts
 * const supabase = await getServerSupabase();
 * const { data: { user } } = await supabase.auth.getUser();
 * ```
 */
export async function getServerSupabase() {
  const cookieStore = await cookies();
  const orgId = await getCurrentOrganizationId();

  const client = createServerClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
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
    global: {
      headers: {
        // Read by public.requested_org_id() in Postgres (0102).
        "x-organization-id": orgId ?? "",
      },
    },
  });

  return client;
}
