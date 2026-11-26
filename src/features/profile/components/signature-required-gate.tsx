"use client";

import * as React from "react";
import Link from "next/link";

import type { BusinessProfile } from "@/features/onboarding/types";
import { updateSignature } from "@/features/profile/actions";
import { FreelancerSignatureCard } from "./freelancer-signature-card";

/**
 * Shown where a document needs the freelancer's signature (new invoice,
 * recurring invoice, new contract) and none is set yet.
 *
 * Onboarding no longer asks for a signature (it was the step where ~38% of
 * signups stalled), so this is usually a brand-new user's first "New
 * invoice". It used to be a dead end that sent them into Settings; now the
 * signature is captured right here and the page continues to the form.
 */
export function SignatureRequiredGate({
  profile,
  title,
  description,
}: {
  profile: BusinessProfile | null;
  title: string;
  description: string;
  /** @deprecated kept for call-site compatibility; the card has its own button. */
  ctaLabel?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <FreelancerSignatureCard
        profile={profile}
        title={title}
        description={description}
        buttonLabel="Add my signature"
        showPreview
        onSave={async (signature) => {
          const res = await updateSignature({
            signatureType: signature.type,
            signatureImageUrl: signature.imageUrl,
            signatureTextValue: signature.textValue,
            signatureFontFamily: signature.fontFamily,
          });
          if (!res.ok) throw new Error(res.error);
          // updateSignature revalidates the dashboard, which re-renders this
          // page into the form; a router.refresh() here rendered it twice.
        }}
      />
      <p className="px-1 text-xs text-muted-foreground">
        You can review it later in{" "}
        <Link href="/dashboard/settings/profile#signature" className="font-medium text-primary hover:underline">
          profile settings
        </Link>
        . Once saved, a signature can&apos;t be swapped, so it stays consistent across documents you&apos;ve issued.
      </p>
    </div>
  );
}
