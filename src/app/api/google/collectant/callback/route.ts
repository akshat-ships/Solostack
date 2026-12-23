import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { callbackPath, cookieName, mailboxConfig } from "@/features/collections/collectant-mailbox";
import { collectantMailbox } from "@/features/collections/collectant-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const config = mailboxConfig();
  if (!config) return new Response(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const jar = await cookies();
  const verifier = jar.get(cookieName)?.value;
  jar.set(cookieName, "", { path: callbackPath, httpOnly: true, maxAge: 0, sameSite: "lax",
    secure: process.env.NODE_ENV === "production" });
  const target = new URL("/dashboard/collections/cases", config.callback);
  try {
    if (!verifier || params.has("error") || params.getAll("state").length !== 1 || params.getAll("code").length !== 1)
      throw new Error("Invalid callback");
    await (await collectantMailbox()).finish(params.get("state")!, verifier, params.get("code")!);
  } catch {
    target.searchParams.set("gmail", "failed");
  }
  return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
