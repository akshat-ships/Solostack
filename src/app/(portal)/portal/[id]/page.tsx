import { getServerSupabase } from "@/lib/supabase/server";
import { getClientPortalProps } from "@/features/portals/client-portal-data";
import { ClientPortalHome } from "@/features/portals/components/client-portal-pages";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await getServerSupabase();
  // RLS: only a member gets the name; everyone else keeps the generic title.
  const { data } = await supabase.from("portals").select("name").eq("id", id).maybeSingle();
  return { title: (data as { name?: string | null } | null)?.name || "Client portal" };
}
export const dynamic = "force-dynamic";

export default async function ClientPortalHomePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getClientPortalProps(id);

  return <ClientPortalHome data={data} />;
}
