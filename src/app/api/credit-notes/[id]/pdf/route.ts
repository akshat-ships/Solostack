import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { buildCreditNotePdfData } from "@/features/documents/builders";
import { renderPdfToBuffer } from "@/features/documents/pdf/render";
import { CreditNotePdf } from "@/features/documents/pdf/credit-note-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/credit-notes/:id/pdf — authenticated credit note PDF (Track 1.4). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const data = await buildCreditNotePdfData(id);
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const buffer = await renderPdfToBuffer(CreditNotePdf({ data }));
  const filename = `credit-note-${data.number.replace(/\//g, "-")}.pdf`;
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}
