"use client";

import { useState } from "react";
import { CheckCircle2, Download, PenLine } from "lucide-react";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { signContractPublicAction } from "@/features/contracts/public-actions";
import { SignatureCaptureModal } from "./signature-capture-modal";

export function ContractSigningPanel({
  token,
  signed,
  contractTitle,
  clientName,
  sellerName,
  sellerEmail,
  pdfUrl,
  pdfFileName,
  accent,
}: {
  token: string;
  signed: boolean;
  contractTitle: string;
  clientName: string;
  sellerName: string;
  sellerEmail?: string | null;
  pdfUrl: string;
  pdfFileName: string;
  accent: string | null;
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSignatureCapture = async (signature: {
    type: "draw" | "type" | "upload";
    imageUrl?: string;
    textValue?: string;
    fontFamily?: string;
    legalName: string;
  }) => {
    return new Promise<void>((resolve, reject) => {
      startTransition(async () => {
        try {
          const formData = new FormData();
          formData.set("token", token);
          formData.set("signatureType", signature.type);
          formData.set("legalName", signature.legalName);

          if (signature.imageUrl) {
            formData.set("signatureImageUrl", signature.imageUrl);
          }
          if (signature.textValue) {
            formData.set("signatureTextValue", signature.textValue);
          }
          if (signature.fontFamily) {
            formData.set("signatureFontFamily", signature.fontFamily);
          }

          const result = await signContractPublicAction(formData);
          if (!result.ok) {
            reject(new Error(result.error || "Failed to save signature"));
            return;
          }
          // Reload to show updated status
          window.location.reload();
          resolve();
        } catch (error) {
          reject(error);
        }
      });
    });
  };

  return (
    <>
      <section className="space-y-5 rounded-2xl border bg-card p-5 sm:p-6">
        {signed ? (
          <div className="space-y-2">
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
              <CheckCircle2 className="h-5 w-5 text-success-strong" /> Signed and recorded
            </h2>
            <p className="text-sm leading-6 text-muted-foreground">
              This agreement has already been signed and is locked for recordkeeping.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold tracking-tight">Sign for {clientName}</h2>
              <p className="text-sm leading-6 text-muted-foreground">
                Type, draw or upload your signature. You both get a timestamped record.
              </p>
            </div>
            <label className="flex cursor-pointer items-start gap-3 text-sm leading-6">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-primary"
              />
              <span>
                I consent to signing this document electronically under the Information Technology Act,
                2000, and agree my electronic signature is legally binding.
              </span>
            </label>
            <Button
              size="lg"
              onClick={() => setIsModalOpen(true)}
              disabled={isPending || !agreed}
              className="w-full"
            >
              <PenLine className="h-4 w-4" />
              {isPending ? "Signing…" : "Sign agreement"}
            </Button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Do not use electronic signature for documents excluded under the First Schedule of the IT
              Act, 2000 (e.g. wills, powers of attorney, negotiable instruments, or property
              conveyances).
            </p>
          </>
        )}
        <div className="flex flex-wrap gap-2 border-t pt-5">
          <Button asChild variant="outline">
            <a href={pdfUrl} download={pdfFileName} rel="noopener">
              <Download className="h-4 w-4" /> Download PDF
            </a>
          </Button>
          {!signed && sellerEmail ? (
            <Button asChild variant="outline">
              <a
                href={`mailto:${sellerEmail}?subject=${encodeURIComponent(`A change to ${contractTitle}`)}`}
              >
                Ask {sellerName} for a change
              </a>
            </Button>
          ) : null}
        </div>
      </section>

      <SignatureCaptureModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSignatureCapture={handleSignatureCapture}
        clientAccent={accent}
        title="Sign agreement"
        description={`"${contractTitle}" — Choose your preferred signing method`}
      />
    </>
  );
}
