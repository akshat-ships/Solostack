import { after } from "next/server";
import { notFound } from "next/navigation";
import { ClientShell } from "@/features/share/components/client-shell";
import { ContractPublicView } from "@/features/share/components/contract-public-view";
import { ContractSigningPanel } from "@/features/share/components/contract-signing-panel";
import {
  getSharedContract,
  recordContractView,
} from "@/features/share/server";
import { buildContractPdfDataByToken } from "@/features/documents/builders";
import { getContractPdfShareUrl } from "@/features/documents/urls";
import { ownerHasCustomBranding } from "@/features/billing/branding-check";
import { StackivoGrowthCta } from "@/components/marketing/stackivo-growth-cta";
import { resolveWhiteLabel } from "@/features/white-label/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface Props {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { token } = await params;
  const data = await buildContractPdfDataByToken(token);
  if (!data) return { title: "Document not found" };
  return {
    title: `${data.kind === "proposal" ? "Proposal" : "Contract"} — ${data.title}`,
    robots: { index: false, follow: false },
  };
}

export default async function PublicContractPage({ params }: Props) {
  const { token } = await params;
  const [shared, viewModel] = await Promise.all([
    getSharedContract(token),
    buildContractPdfDataByToken(token),
  ]);
  if (!shared || !viewModel) notFound();

  after(() => recordContractView(token));

  const [isContractBranded, whiteLabel] = await Promise.all([
    ownerHasCustomBranding(shared.user_id),
    resolveWhiteLabel(shared.user_id, (shared as { organization_id?: string | null }).organization_id),
  ]);

  const signed = shared.status === "signed";
  const slug = viewModel.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  return (
    <ClientShell
      senderName={viewModel.seller.businessName}
      logoUrl={viewModel.seller.logoDataUrl}
      accent={viewModel.brandColor}
      aside={`For ${viewModel.client.name}`}
      whiteLabel={Boolean(whiteLabel)}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)]">
        <ContractPublicView data={viewModel} />
        <aside className="space-y-4 lg:sticky lg:top-6">
          <ContractSigningPanel
            token={token}
            signed={signed}
            contractTitle={viewModel.title}
            clientName={viewModel.client.name}
            sellerName={viewModel.seller.businessName}
            sellerEmail={viewModel.seller.email}
            accent={viewModel.brandColor}
            pdfUrl={getContractPdfShareUrl(token)}
            pdfFileName={`${viewModel.kind}-${slug || viewModel.kind}.pdf`}
          />
        </aside>
      </div>
      {!isContractBranded ? <StackivoGrowthCta kind="contract" /> : null}
    </ClientShell>
  );
}
