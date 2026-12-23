import type { OrgRole } from "@/lib/supabase/types";

// Reading a workspace and issuing documents are separate decisions. New or
// missing roles must never inherit write access by default.
export function invoiceAccess(role: OrgRole | null, businessReady: boolean) {
  if (role !== "owner" && role !== "admin" && role !== "member") return "read";
  return businessReady ? "write" : "setup";
}
