import * as React from "react";
import { CheckCircle2, Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { getProposalBillingGuidance } from "../intelligence";
import type { PublicProposalData } from "../public";
import { acceptPublicProposalAction } from "../actions";

export function ProposalPublicView({ data, pdfUrl }: { data: PublicProposalData; pdfUrl?: string }) {
  const { proposal, items, seller, client, project } = data;
  const sellerName = seller?.business_name || seller?.company_name || seller?.full_name || "Freelancer";
  const clientName = client?.business_name || client?.full_name || "Client";
  const sellerEmail = seller?.business_email || seller?.email || null;
  const clientEmail = client?.email ?? null;
  const total = Number(proposal.total_amount);
  const subtotal = Number(proposal.subtotal);
  const taxAmount = Number(proposal.tax_amount);
  const guidance = getProposalBillingGuidance({
    seller: {
      gstRegistered: seller?.gst_registered ?? false,
      stateCode: seller?.state_code ?? null,
      defaultGstRate: seller?.invoice_default_gst_rate ?? 18,
      lutNumber: seller?.lut_number ?? null,
    },
    client: client
      ? {
          id: client.id,
          country: client.country,
          currency: client.currency,
          isForeign: client.is_foreign,
          gstRegistered: client.gst_registered,
          stateCode: client.state_code,
        }
      : null,
    fallbackCurrency: proposal.currency,
  });

  const money = (value: number) => formatMoney(value, proposal.currency);

  return (
    <article className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <header className="lg:col-span-2">
        <h1 className="page-title text-balance text-4xl sm:text-6xl">{proposal.title}</h1>
        <p className="mt-3 text-sm text-muted-foreground sm:text-base">
          {project?.name ? `For ${project.name}. ` : ""}Prepared by {sellerName} for {clientName}.
        </p>
      </header>

      <div className="min-w-0 space-y-8">
        <Block title="What you get">
          <Items items={items} money={money} />
        </Block>
        <Block title="What this covers">
          <TextBlock value={proposal.scope} empty="Scope will be confirmed before kickoff." />
        </Block>
        <Block title="What you receive">
          <TextBlock
            value={proposal.deliverables}
            empty="Deliverables will be confirmed before kickoff."
          />
        </Block>
        <Block title="When it happens">
          <TextBlock value={proposal.timeline} empty="Timeline will be mutually confirmed." />
        </Block>
        <Block title="Terms">
          <TextBlock value={proposal.terms} empty="Commercial terms will be confirmed in writing." />
        </Block>
        <div className="grid gap-6 border-t pt-6 sm:grid-cols-2">
          <PartyBlock heading="From" name={sellerName} email={sellerEmail}>
            {seller?.business_phone || seller?.phone ? (
              <p>{seller.business_phone || seller.phone}</p>
            ) : null}
            {formatSellerAddress(seller).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </PartyBlock>
          <PartyBlock heading="For" name={clientName} email={clientEmail}>
            {client?.phone ? <p>{client.phone}</p> : null}
            {client?.billing_address || client?.address ? (
              <p>{client.billing_address || client.address}</p>
            ) : null}
          </PartyBlock>
        </div>
      </div>

      <aside className="space-y-5 rounded-2xl border bg-card p-5 sm:p-6 lg:sticky lg:top-6">
        <div>
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="figure mt-1 text-5xl">{money(total)}</p>
        </div>
        <dl className="divide-y border-y text-sm">
          {taxAmount > 0 ? (
            <>
              <Row label="Subtotal" value={money(subtotal)} />
              <Row label="Tax / charges" value={money(taxAmount)} />
            </>
          ) : null}
          {data.schedule.map((m, i) => (
            <Row
              key={`${i}-${m.label}`}
              label={m.label}
              note={`${Number.isInteger(m.share) ? m.share : m.share.toFixed(1)}%, ${
                m.onAcceptance
                  ? "due when you accept"
                  : m.isBalance
                    ? "on completion"
                    : "when this stage is delivered"
              }`}
              value={money(m.amount)}
            />
          ))}
        </dl>
        {data.schedule.length > 0 && taxAmount > 0 ? (
          <p className="text-xs text-muted-foreground">
            Payment stages are before GST. GST is added on each invoice.
          </p>
        ) : null}
        <p className="text-xs leading-relaxed text-muted-foreground">{guidance.publicNote}</p>
        <AcceptancePanel proposal={proposal} schedule={data.schedule} sellerName={sellerName} />
        <div className="flex flex-wrap gap-2">
          {sellerEmail ? (
            <Button asChild variant="outline">
              <a
                href={`mailto:${sellerEmail}?subject=${encodeURIComponent(`A change to ${proposal.title}`)}`}
              >
                Ask for a change
              </a>
            </Button>
          ) : null}
          {pdfUrl ? (
            <Button asChild variant="outline">
              <a href={pdfUrl} target="_blank" rel="noreferrer">
                <Download className="h-4 w-4" /> Download PDF
              </a>
            </Button>
          ) : null}
        </div>
        {proposal.valid_until ? (
          <p className="text-xs text-muted-foreground">
            Valid until {formatDate(proposal.valid_until)}.
          </p>
        ) : null}
      </aside>
    </article>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 font-display text-2xl font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Items({
  items,
  money,
}: {
  items: PublicProposalData["items"];
  money: (value: number) => string;
}) {
  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">Pricing will be confirmed in writing.</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-start justify-between gap-4 rounded-2xl border bg-card p-4 sm:p-5"
        >
          <div className="min-w-0">
            <p className="font-semibold leading-6">{item.description}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {Number(item.quantity)} at {money(Number(item.unit_price))}
            </p>
          </div>
          <p className="shrink-0 font-bold tabular-nums">{money(Number(item.amount))}</p>
        </li>
      ))}
    </ul>
  );
}

function Row({ label, note, value }: { label: string; note?: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt>
        {label}
        {note ? <span className="block text-xs text-muted-foreground">{note}</span> : null}
      </dt>
      <dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function PartyBlock({
  heading,
  name,
  email,
  children,
}: {
  heading: string;
  name: string;
  email: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 text-sm">
      <p className="text-muted-foreground">{heading}</p>
      <p className="mt-1 font-semibold">{name}</p>
      <div className="mt-1 space-y-0.5 text-muted-foreground">
        {email ? <p className="break-words">{email}</p> : null}
        {children}
      </div>
    </div>
  );
}

function TextBlock({ value, empty }: { value: string | null; empty: string }) {
  const lines = (value?.trim() || empty)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const bulletLines = lines.filter((line) => /^[-*]\s+/.test(line));
  const hasOnlyBullets = bulletLines.length > 0 && bulletLines.length === lines.length;

  if (hasOnlyBullets) {
    return (
      <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
        {lines.map((line) => (
          <li key={line} className="flex gap-2">
            <CheckCircle2 className="mt-1 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>{line.replace(/^[-*]\s+/, "")}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-3 text-sm leading-7 text-muted-foreground">
      {lines.map((line) =>
        /^[-*]\s+/.test(line) ? (
          <p key={line} className="flex gap-2">
            <CheckCircle2 className="mt-1.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>{line.replace(/^[-*]\s+/, "")}</span>
          </p>
        ) : (
          <p key={line}>{line}</p>
        ),
      )}
    </div>
  );
}

function AcceptancePanel({
  proposal,
  schedule,
  sellerName,
}: {
  proposal: PublicProposalData["proposal"];
  schedule: PublicProposalData["schedule"];
  sellerName: string;
}) {
  const deposit = schedule.find((m) => m.onAcceptance);
  const depositDue =
    deposit?.invoice && deposit.invoice.token && deposit.invoice.status !== "paid" ? deposit : null;
  if ((proposal.status === "accepted" || proposal.status === "converted") && depositDue) {
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-lg font-bold">
          <CheckCircle2 className="h-5 w-5 text-success-strong" /> Accepted, thank you
        </p>
        <p className="text-sm leading-6 text-muted-foreground">
          The next step is the {depositDue.label.toLowerCase()}. Paying it now lets work start straight
          away. A copy of the invoice is in your email.
        </p>
        <Button asChild size="lg" className="h-auto min-h-12 w-full whitespace-normal">
          <a href={`/i/${depositDue.invoice!.token}`}>
            Pay {depositDue.label.toLowerCase()},{" "}
            {formatMoney(depositDue.invoice!.total, proposal.currency)}
          </a>
        </Button>
      </div>
    );
  }
  if (proposal.status === "accepted" || (proposal.status === "converted" && deposit)) {
    return (
      <div className="rounded-lg bg-success-subtle p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold text-success-strong">
          <CheckCircle2 className="h-5 w-5" /> Proposal accepted
        </p>
        <p className="mt-1 leading-6">
          {deposit?.invoice?.status === "paid"
            ? `${deposit.label} received, thank you. Work can begin.`
            : `${sellerName} can now move it into a contract, project, or invoice.`}
        </p>
      </div>
    );
  }

  return (
    <div id="respond" className="scroll-mt-4 space-y-3">
      <form action={acceptPublicProposalAction}>
        <input type="hidden" name="token" value={proposal.public_token} />
        <Button type="submit" size="lg" className="w-full">
          Accept this proposal
        </Button>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {deposit
          ? `Accepting agrees to the payment stages above. You'll get the ${deposit.label.toLowerCase()} invoice right away and can pay it here. It takes one click and is not an e-signature contract.`
          : `Accepting lets ${sellerName} prepare the next step: a contract, project, or invoice. It takes one click and is not an e-signature contract.`}
      </p>
      {/* Phones: the accept panel is at the end of a long page. This scrolls to
          it, where accepting is explained, rather than accepting in one tap. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card px-4 py-3 lg:hidden">
        <Button asChild size="lg" className="w-full">
          <a href="#respond">Review and accept</a>
        </Button>
      </div>
    </div>
  );
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatSellerAddress(seller: PublicProposalData["seller"]) {
  return [
    seller?.address_line1,
    seller?.address_line2,
    [seller?.city, seller?.postal_code].filter(Boolean).join(" "),
    seller?.country,
  ].filter((line): line is string => Boolean(line));
}
