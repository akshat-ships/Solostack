import type { SupabaseClient } from "@supabase/supabase-js";
import type { OrganizationDatabase } from "./types";

/**
 * Strictly-typed view of a Supabase client for org tables and org RPCs.
 *
 * The app-wide `Database` type does not satisfy supabase-js's schema
 * constraints, so queries through it infer `never`. `OrganizationDatabase`
 * wraps the org tables/functions so they type-check. Same client, same
 * session, same RLS — this is a type-level cast only.
 */
export type OrgSupabaseClient = SupabaseClient<OrganizationDatabase>;

export function asOrgClient(client: unknown): OrgSupabaseClient {
  return client as OrgSupabaseClient;
}
