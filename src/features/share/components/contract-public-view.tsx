import * as React from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import type { ContractPdfData } from "@/features/documents/pdf/contract-pdf";
import { SignatureMark } from "@/features/contracts/components/signature-mark";
import { parseContractContent } from "@/features/contracts/content";
import { hasSignatureReference } from "@/features/contracts/signatures";
import { clientFacingContractStatus } from "@/features/contracts/status";
import { cn } from "@/lib/utils";

interface Props {
  data: ContractPdfData;
}

export function ContractPublicView({ data }: Props) {
  const parsedContent = parseContractContent(data.content);
  const isSigned = data.status === "signed";

  return (
    <article className="min-w-0 rounded-2xl border bg-card p-5 sm:p-9">
      <h1 className="page-title text-balance sm:text-4xl">{data.title}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Between {data.seller.legalName ?? data.seller.businessName}
        {data.seller.legalName && data.seller.legalName !== data.seller.businessName
          ? `, trading as ${data.seller.businessName},`
          : ""}{" "}
        and {data.client.name}. Issued {formatDate(data.issuedAt)}
        {data.expiresAt ? `, open until ${formatDate(data.expiresAt)}` : ""}.
        {data.valueAmount !== null ? ` Worth ${formatCurrency(data.valueAmount, data.currency)}.` : ""}
      </p>
      <p
        className={cn(
          "mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
          isSigned ? "bg-success-subtle text-success-strong" : "bg-muted text-muted-foreground",
        )}
      >
        {isSigned ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
        {clientFacingContractStatus(data.status)}
      </p>

      <ol className="mt-8 space-y-6 text-sm leading-7">
        {parsedContent.sections.length > 0
          ? parsedContent.sections.map((section, i) => (
              <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)]">
                <span aria-hidden className="font-bold tabular-nums text-primary">
                  {i + 1}
                </span>
                <div>
                  <h2 className="font-bold">{section.heading}</h2>
                  <p className="whitespace-pre-wrap text-foreground/80">{section.body}</p>
                </div>
              </li>
            ))
          : parsedContent.paragraphs.map((p, i) => (
              <li key={i} className="whitespace-pre-wrap text-foreground/80">
                {p}
              </li>
            ))}
      </ol>

      <section className="mt-8 grid gap-6 border-t pt-6 sm:grid-cols-2">
        <Party heading="From" name={data.seller.businessName}>
          {data.seller.email ? <p>{data.seller.email}</p> : null}
          {formatAddressLines(data.seller.addressLines).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </Party>
        <Party heading="For" name={data.client.name}>
          {data.client.detailLines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </Party>
      </section>

      {data.kind === "contract" && (
        <section className="mt-6 border-t pt-6">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-success" />
              Signature record
            </div>
            <p className="hidden text-xs text-muted-foreground sm:block">
              Every signature is timestamped and stored for both parties.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <SignatureBlock
              label="Freelancer"
              partyName={
                data.seller.signature?.legalName ?? data.seller.legalName ?? data.seller.businessName
              }
              email={data.seller.email}
              signedAt={data.seller.signature?.signedAt ?? data.issuedAt}
              signature={data.seller.signature}
              fallback="Signature on file"
            />
            <SignatureBlock
              label="Client"
              partyName={data.clientSignature?.legalName ?? data.signerName ?? data.client.name}
              email={data.clientSignature?.signerEmail ?? data.signerEmail}
              signedAt={data.clientSignature?.signedAt ?? data.signedAt}
              signature={data.clientSignature}
              fallback="Awaiting signature"
            />
          </div>
        </section>
      )}
    </article>
  );
}

function Party({
  heading,
  name,
  children,
}: {
  heading: string;
  name: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">{heading}</p>
      <p className="mt-2 text-sm font-semibold">{name}</p>
      <div className="mt-1 space-y-0.5 text-xs leading-5 text-muted-foreground">{children}</div>
    </div>
  );
}

function SignatureBlock({
  label,
  partyName,
  email,
  signedAt,
  signature,
  fallback,
}: {
  label: string;
  partyName: string;
  email?: string | null;
  signedAt?: string | null;
  signature: ContractPdfData["clientSignature"] | ContractPdfData["seller"]["signature"];
  fallback: string;
}) {
  const signed = hasSignatureReference(signature);

  return (
    <div className="rounded-lg bg-muted p-4">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <div className="mt-4 flex h-20 items-end border-b border-dashed pb-2">
        <SignatureMark signature={signature} fallbackName={fallback} alt={`${label} signature`} />
      </div>
      <div className="mt-3 flex flex-col gap-1 text-sm">
        <p className="font-semibold">{partyName}</p>
        {email && <p className="text-xs text-muted-foreground">{email}</p>}
        <p className={cn("text-xs", signed ? "text-success" : "text-muted-foreground")}>
          {signed && signedAt ? `Signed on ${formatDate(signedAt)}` : fallback}
        </p>
      </div>
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function formatCurrency(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function formatAddressLines(lines: string[]): string[] {
  if (lines.length < 2) return lines;
  const last = lines.at(-1);
  const previous = lines.at(-2);
  if (!last || !previous || !isCountryLine(last)) return lines;
  return [...lines.slice(0, -2), `${previous}, ${last.toUpperCase()}`];
}

function isCountryLine(value: string): boolean {
  return /^[A-Z]{2}$/i.test(value.trim());
}
