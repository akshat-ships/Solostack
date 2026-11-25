import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { loadGstr1 } from "@/features/compliance/gstr1/server";
import { buildXlsx } from "@/features/compliance/gstr1/xlsx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/compliance/gstr1?period=2026-11 | 2026-27-Q3 — GSTR-1 workbook (Track 1.5). */
export async function GET(req: Request) {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const period = new URL(req.url).searchParams.get("period") ?? "";
  const data = await loadGstr1(period);
  if (!data) return NextResponse.json({ error: "Invalid period" }, { status: 400 });

  const bytes = buildXlsx(data.sheets);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="stackivo-gstr1-${period}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
