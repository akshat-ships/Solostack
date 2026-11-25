import { PublicLeadFormView } from "@/features/lead-forms/components/public-lead-form-view";
import { getPublicLeadForm } from "@/features/lead-forms/server";
import { resolveWhiteLabel } from "@/features/white-label/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const form = await getPublicLeadForm(slug);
  const whiteLabel = await resolveWhiteLabel(form.user_id, (form as unknown as { organization_id?: string | null }).organization_id);
  return {
    title: form.title,
    description: form.description ?? (whiteLabel ? "Project inquiry" : "Project inquiry powered by Stackivo"),
  };
}

export default async function PublicLeadFormPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const form = await getPublicLeadForm(slug);

  return <PublicLeadFormView form={form} whiteLabel={await resolveWhiteLabel(form.user_id, (form as unknown as { organization_id?: string | null }).organization_id)} />;
}
