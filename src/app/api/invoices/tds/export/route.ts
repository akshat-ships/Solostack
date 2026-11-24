import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { loadTdsLedger } from "@/features/compliance/tds/server";
import { buildTdsLedgerCsv } from "@/features/compliance/tds/ledger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/invoices/tds/export?fy=2026-27 — TDS ledger as CSV. */
export async function GET(req: Request) {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const fy = new URL(req.url).searchParams.get("fy");
  const { fy: resolved, rows } = await loadTdsLedger(fy);
  return new NextResponse(buildTdsLedgerCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="stackivo-tds-ledger-FY${resolved}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
