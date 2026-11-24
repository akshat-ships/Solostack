/**
 * Browser-side Supabase client.
 *
 * Use inside Client Components and client-only hooks. Reads/writes go through
 * the anon key and are subject to RLS policies declared in
 * `supabase/migrations/0003_rls_policies.sql`.
 *
 * Do NOT use from Server Components — use `getServerSupabase()` instead.
 */

import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/config/env";
import type { Database } from "./types";

let browserClient: ReturnType<typeof createBrowserClient<Database>> | null = null;

/**
 * Returns a memoised browser Supabase client. We memoise because the SSR
 * package sets up storage + auth listeners on construction, and creating
 * multiple clients in the same tab leaks event listeners.
 */
export function getBrowserSupabase() {
  if (browserClient) return browserClient;
  browserClient = createBrowserClient<Database>(
    env.supabaseUrl,
    env.supabaseAnonKey,
    { global: { fetch: fetchWithActiveOrg } },
  );
  return browserClient;
}

/** Same cookie the server reads (see features/organizations/server-context). */
const ORG_COOKIE = "stackivo_current_org_id";

/**
 * Send the active org on every request, like the server client does, so RLS
 * scopes browser queries to the same workspace. Read per request because the
 * user can switch orgs without the memoised client being recreated. Postgres
 * re-validates membership (public.current_org_id), so this is not trusted.
 */
const fetchWithActiveOrg: typeof fetch = (input, init) => {
  const orgId = readCookie(ORG_COOKIE);
  if (!orgId) return fetch(input, init);
  const headers = new Headers(init?.headers);
  headers.set("x-organization-id", orgId);
  return fetch(input, { ...init, headers });
};

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}
