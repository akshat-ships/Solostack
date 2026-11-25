import "server-only";

/**
 * Credit note PDF (Track 1.4).
 *
 * A GST credit note (CGST Act s. 34, Rule 53) must show: the supplier's and
 * recipient's names and GSTINs, its own serial number and date, the original
 * invoice number and date, the value and tax being credited, and a signature
 * line. A "financial" credit note (no GST adjustment) says so plainly.
 */

import * as React from "react";
import { Document } from "@react-pdf/renderer";
import type { ResolvedBrand } from "./brand";
import {
  AmountHero,
  Badge,
  DocumentFooter,
  DocumentHeader,
  DocumentPage,
  LineItemsTable,
  MetaGrid,
  NoteBlock,
  PartyPair,
  Section,
  TableCellText,
  formatCurrency,
  formatDate,
  type TableColumn,
} from "./primitives";

export interface CreditNotePdfData {
  number: string;
  issueDate: string;
  status: "issued" | "cancelled";
  invoiceNumber: string;
  invoiceDate: string;
  reasonLabel: string;
  reasonNote: string | null;
  gstAdjusted: boolean;
  currency: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  placeOfSupply: string | null;
  brand: ResolvedBrand;
  client: {
    name: string;
    companyName: string | null;
    email: string | null;
    addressLines: string[];
    gstin: string | null;
  };
}

type Row = { label: string; amount: number; bold?: boolean };

export function CreditNotePdf({ data }: { data: CreditNotePdfData }) {
  const rows: Row[] = [{ label: `Value credited against invoice ${data.invoiceNumber}`, amount: data.taxable }];
  if (data.cgst > 0) rows.push({ label: "CGST", amount: data.cgst });
  if (data.sgst > 0) rows.push({ label: "SGST / UTGST", amount: data.sgst });
  if (data.igst > 0) rows.push({ label: "IGST", amount: data.igst });
  rows.push({ label: "Total credit", amount: data.total, bold: true });

  return (
    <Document title={`Credit note ${data.number}`} author={data.brand.businessName} subject={`Credit note against invoice ${data.invoiceNumber}`}>
      <DocumentPage brand={data.brand}>
        <DocumentHeader
          brand={data.brand}
          eyebrow="CREDIT NOTE"
          title={data.number}
          subtitle={`Against invoice ${data.invoiceNumber} dated ${formatDate(data.invoiceDate)}`}
          decoration={
            data.status === "cancelled" ? (
              <Badge tone="danger" brandAccent={data.brand.accent} label="CANCELLED" />
            ) : undefined
          }
        />

        <AmountHero
          eyebrow="Amount credited"
          amount={formatCurrency(data.total, data.currency)}
          sub={data.gstAdjusted ? "Includes GST reversed on the original invoice" : "No GST adjustment"}
        />

        <MetaGrid
          items={[
            { label: "Credit note #", value: data.number },
            { label: "Date", value: formatDate(data.issueDate) },
            { label: "Original invoice", value: data.invoiceNumber },
            { label: "Invoice date", value: formatDate(data.invoiceDate) },
          ]}
        />

        <PartyPair
          left={{
            label: "Issued to",
            name: data.client.name,
            lines: [
              ...(data.client.companyName ? [data.client.companyName] : []),
              ...data.client.addressLines.slice(0, 4),
              ...(data.client.gstin ? [`GSTIN: ${data.client.gstin}`] : []),
              ...(data.placeOfSupply ? [`Place of supply: ${data.placeOfSupply}`] : []),
            ],
          }}
          right={{
            label: "Issued by",
            name: data.brand.businessName,
            lines: [
              ...(data.brand.legalName ? [data.brand.legalName] : []),
              ...data.brand.addressLines.slice(0, 4),
              ...(data.brand.gstin ? [`GSTIN: ${data.brand.gstin}`] : []),
            ],
          }}
        />

        <Section eyebrow="Credit">
          <LineItemsTable<Row> brand={data.brand} rows={rows} columns={COLUMNS(data.currency)} zebra={false} />
        </Section>

        <NoteBlock label="Reason" accent={data.brand.accent}>
          {data.reasonLabel}
          {data.reasonNote ? ` — ${data.reasonNote}` : ""}
        </NoteBlock>

        <NoteBlock label="Statement" accent={data.brand.accent}>
          {data.gstAdjusted
            ? `Credit note issued under section 34 of the CGST Act, 2017, reducing the taxable value and GST of invoice ${data.invoiceNumber}.`
            : `Commercial credit note: it reduces the amount payable on invoice ${data.invoiceNumber} but does not reduce the GST already charged on it.`}
          {"\n\n"}For {data.brand.legalName || data.brand.businessName} — Authorised signatory
        </NoteBlock>

        <DocumentFooter brand={data.brand} label={`Credit note ${data.number}`} />
      </DocumentPage>
    </Document>
  );
}

function COLUMNS(currency: string): TableColumn<Row>[] {
  return [
    { key: "label", header: "Description", flex: 4, render: (r) => <TableCellText bold={r.bold}>{r.label}</TableCellText> },
    {
      key: "amt",
      header: "Amount",
      flex: 1.3,
      align: "right",
      render: (r) => (
        <TableCellText align="right" bold={r.bold}>
          {formatCurrency(r.amount, currency)}
        </TableCellText>
      ),
    },
  ];
}
