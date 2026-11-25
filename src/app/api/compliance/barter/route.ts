import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { invoiceNumbersFor, listBarter } from "@/features/compliance/barter/server";
import { buildBarterCsv } from "@/features/compliance/barter/summary";
import { parseFinancialYear } from "@/features/compliance/tds/ledger";
import { istDateOf } from "@/features/compliance/msme/claim";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/compliance/barter?fy=2026-27 — barter log CSV (Track 1.7). */
export async function GET(req: Request) {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { fy, start, end } = parseFinancialYear(new URL(req.url).searchParams.get("fy"), istDateOf());
  const entries = await listBarter({ start, end });
  const numbers = await invoiceNumbersFor(entries.map((e) => e.invoiceId).filter((v): v is string => Boolean(v)));
  return new NextResponse(buildBarterCsv(entries, numbers), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="stackivo-barter-FY${fy}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
