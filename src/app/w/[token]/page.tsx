import { headers } from "next/headers";
import { notFound } from "next/navigation";

import {
  getSharedWelcomeDocument,
  recordWelcomeView,
} from "@/features/welcome-documents/server";
import { WelcomePublicView } from "@/features/welcome-documents/components/welcome-public-view";
import { getPublicSender } from "@/features/share/sender";
import { resolveWhiteLabel } from "@/features/white-label/server";
import { getServerSupabase } from "@/lib/supabase/server";

interface PageProps {
  params: Promise<{ token: string }>;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps) {
  const { token } = await params;
  const doc = await getSharedWelcomeDocument(token);
  return {
    title: doc ? doc.title : "Welcome",
    robots: { index: false, follow: false },
  };
}

/**
 * Public viewer for a Welcome Document. Reached by anonymous clients
 * via `/w/<token>`; the token is the only capability check. We:
 *   1. Resolve the doc by token
 *   2. Record a throttled view (best-effort, never blocks the render)
 *   3. Render brand-coloured, mobile-first onboarding page with optional ack
 */
export default async function PublicWelcomePage({ params }: PageProps) {
  const { token } = await params;
  const doc = await getSharedWelcomeDocument(token);
  if (!doc) notFound();

  const h = await headers();
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    h.get("x-real-ip") ??
    null;
  const userAgent = h.get("user-agent");

  // If the visitor happens to be authenticated (eg. accessing from a
  // portal context) capture their identity for richer view records.
  let viewerUserId: string | null = null;
  let viewerEmail: string | null = null;
  try {
    const supabase = await getServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    viewerUserId = user?.id ?? null;
    viewerEmail = user?.email ?? null;
  } catch {
    /* anonymous */
  }

  // Best-effort. Never block the render on this side-effect.
  await recordWelcomeView(token, {
    ip,
    userAgent,
    viewerUserId,
    viewerEmail,
  }).catch(() => undefined);

  const [sender, whiteLabel] = await Promise.all([
    getPublicSender(doc.user_id),
    resolveWhiteLabel(doc.user_id, (doc as unknown as { organization_id?: string | null }).organization_id),
  ]);

  return <WelcomePublicView doc={doc} sender={sender} whiteLabel={Boolean(whiteLabel)} />;
}
