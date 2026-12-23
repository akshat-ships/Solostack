import { notFound } from "next/navigation";
import { PublicEnquiryForm } from "../(public)/p/[slug]/enquiry-form";
import type { ContractPdfData } from "@/features/documents/pdf/contract-pdf";
import { PublicLeadFormView } from "@/features/lead-forms/components/public-lead-form-view";
import { STANDARD_LEAD_FIELDS } from "@/features/lead-forms/fields";
import { MeetingConfirmView } from "@/features/meetings/components/meeting-confirm-view";
import { ClientPortalHome } from "@/features/portals/components/client-portal-pages";
import { PublicProfileView } from "@/features/profile/components/public-profile-view";
import { ProposalPublicView } from "@/features/proposals/components/proposal-public-view";
import { QuestionnaireFillView } from "@/features/questionnaires/components/questionnaire-fill-view";
import { renderUpiQrSvg } from "@/features/invoices/upi";
import { clientThemeVars } from "@/features/share/client-theme";
import { ClientShell } from "@/features/share/components/client-shell";
import { ContractPublicView } from "@/features/share/components/contract-public-view";
import { ContractSigningPanel } from "@/features/share/components/contract-signing-panel";
import { PublicInvoiceView } from "@/features/share/components/public-invoice-view";
import { WelcomePublicView } from "@/features/welcome-documents/components/welcome-public-view";

export const metadata = { title: "Client page preview", robots: { index: false } };

const accent = "8A2F4F";
const seller = {
  businessName: "Riya Studio",
  legalName: "Riya Example",
  email: "riya@example.com",
  addressLines: ["12 Sample Road", "Pune 411001"],
  gstin: null,
  logoDataUrl: null,
  signature: null,
};
const client = {
  name: "Aster House",
  companyName: null,
  email: "accounts@example.com",
  addressLines: ["4 Example Lane", "Mumbai 400001"],
  detailLines: ["accounts@example.com", "Mumbai 400001"],
  gstin: null,
  stateCode: "27",
};
const slots = [24, 24, 24, 26, 26, 27].map(
  (d, i) => `2026-12-${d}T${String(5 + i).padStart(2, "0")}:30:00Z`,
);

// The samples hold only the fields each page reads, so they are cast here.
/* eslint-disable @typescript-eslint/no-explicit-any */
const views: Record<string, () => React.ReactNode | Promise<React.ReactNode>> = {
  invoice: async () => {
    const vpa = "riya@example";
    const { svg, uri } = await renderUpiQrSvg({
      vpa,
      payeeName: "Riya Studio",
      amount: 15000,
      note: "RS-035",
      ref: "RS-035",
    });
    return (
      <PublicInvoiceView
        token="preview"
        viewModel={
          {
            invoiceNumber: "RS-035",
            issueDate: "2026-11-26",
            dueDate: "2026-12-10",
            currency: "INR",
            brandColor: accent,
            taxMode: "non_gst",
            subtotal: 35000,
            discount: 0,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            totalAmount: 35000,
            items: [
              {
                description: "Reels for Winter launch",
                quantity: 2,
                unitPrice: 17500,
                gstRate: 0,
                amount: 35000,
              },
            ],
            notes: "Thank you for working with us.",
            terms: null,
            seller,
            client,
          } as any
        }
        status="overdue"
        currency="INR"
        invoiceTotal={35000}
        payableNow={15000}
        cashSoFar={20000}
        tdsSoFar={0}
        tdsToDeduct={0}
        creditedSoFar={0}
        msmeInterest={0}
        isInternationalInvoice={false}
        payConnections={[]}
        upiPanelProps={{ qrSvg: svg, vpa, upiUri: uri }}
        paysDirectly
        pendingClaim={null}
        defaultClaimMethod="upi"
        today="2026-12-23"
        pdfUrl="#"
        showGrowthCta={false}
        whiteLabel={false}
      />
    );
  },
  proposal: () => (
    <ClientShell senderName="Riya Studio" accent={accent} aside="For Saffron Agency">
      <ProposalPublicView
        pdfUrl="#"
        data={
          {
            proposal: {
              title: "Two bright reels for your summer range",
              status: "sent",
              total_amount: 57000,
              subtotal: 57000,
              tax_amount: 0,
              currency: "INR",
              valid_until: "2027-01-04",
              scope: "Outdoors, colour and people laughing, live by 1 March.",
              deliverables: "- Two reels, filmed and edited\n- One round of changes each",
              timeline: "Plan on 12 January\nFilming on 26 January\nFinals on 22 February",
              terms: "Raw footage stays with Riya Studio.",
              public_token: "preview",
            },
            items: [
              {
                id: "1",
                description: "Two reels, filmed and edited",
                quantity: 2,
                unit_price: 23000,
                amount: 46000,
              },
              {
                id: "2",
                description: "Six months on your own channels",
                quantity: 1,
                unit_price: 11000,
                amount: 11000,
              },
            ],
            seller: { business_name: "Riya Studio", business_email: "riya@example.com", country: "IN" },
            client: {
              business_name: "Saffron Agency",
              email: "hello@example.com",
              country: "IN",
              currency: "INR",
            },
            project: null,
            logoUrl: null,
            schedule: [
              {
                label: "Deposit",
                amount: 28500,
                share: 50,
                onAcceptance: true,
                isBalance: false,
                invoice: null,
              },
              {
                label: "Balance",
                amount: 28500,
                share: 50,
                onAcceptance: false,
                isBalance: true,
                invoice: null,
              },
            ],
          } as any
        }
      />
    </ClientShell>
  ),
  sign: () => {
    const data = {
      kind: "contract",
      title: "Podcast editing agreement",
      status: "sent",
      content: [
        "1. The work\nRiya Studio will deliver eight edited podcast episodes for season 2.",
        "2. The fee\nThe fee is ₹64,000, half before work starts and half within 15 days of the last episode.",
        "3. Changes\nThe fee includes two rounds per episode. Extra rounds are ₹2,000 each.",
      ].join("\n\n"),
      issuedAt: "2026-12-21",
      expiresAt: null,
      valueAmount: 64000,
      currency: "INR",
      seller,
      client,
      clientSignature: null,
      signerName: null,
      signerEmail: null,
      signedAt: null,
    } as unknown as ContractPdfData;
    return (
      <ClientShell senderName="Riya Studio" accent={accent} aside="For Aster House">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)]">
          <ContractPublicView data={data} />
          <aside className="lg:sticky lg:top-6">
            <ContractSigningPanel
              token="preview"
              signed={false}
              contractTitle={data.title}
              clientName="Aster House"
              sellerName="Riya Studio"
              sellerEmail={seller.email}
              pdfUrl="#"
              pdfFileName="agreement.pdf"
              accent={accent}
            />
          </aside>
        </div>
      </ClientShell>
    );
  },
  book: () => (
    <MeetingConfirmView
      token="preview"
      hostName="Riya Studio"
      accent={accent}
      meeting={{
        topic: "Kick-off",
        notes: null,
        durationMinutes: 30,
        proposedSlots: slots,
        scheduledAt: null,
        status: "proposed",
        meetLink: null,
      }}
    />
  ),
  form: () => (
    <PublicLeadFormView
      senderName="Riya Studio"
      form={
        {
          id: "preview",
          name: "Website enquiries",
          title: "Tell me about your project",
          description: "Three minutes, and I’ll reply within two working days.",
          brand_color: accent,
          fields: STANDARD_LEAD_FIELDS,
        } as any
      }
    />
  ),
  questions: () => (
    <QuestionnaireFillView
      token="preview"
      hostName="Riya Studio"
      accent={accent}
      send={{
        title: "Podcast brief",
        description: null,
        layout: "guided",
        collectRespondentIdentity: false,
        questions: [
          {
            id: "a",
            type: "single_choice",
            label: "Who is the podcast for?",
            required: true,
            options: ["New listeners", "Existing customers"],
          },
          { id: "b", type: "long_text", label: "What should people remember?", required: false },
        ] as any,
      }}
    />
  ),
  welcome: () => (
    <WelcomePublicView
      sender={{ name: "Riya Studio", accent, logoUrl: null }}
      whiteLabel={false}
      doc={
        {
          title: "Working with Riya",
          intro: "How we’ll get from brief to finished reels.",
          public_token: "preview",
          brand_color: null,
          content: JSON.stringify([
            {
              id: "1",
              heading: "How to reach me",
              body: "Email is best. I reply within one working day.",
            },
            {
              id: "2",
              heading: "How feedback works",
              body: "- One person gathers the notes\n- Two rounds are included",
            },
            { id: "3", heading: "How payment works", body: "Half to book, half on delivery." },
          ]),
        } as any
      }
    />
  ),
  portal: () => (
    <div
      className="client-theme min-h-svh bg-background px-4 py-6 sm:px-6"
      style={clientThemeVars(accent)}
    >
      <ClientPortalHome
        data={
          {
            portalId: "preview",
            portalName: "Winter launch",
            brandColor: accent,
            role: "client",
            currentUserId: "client",
            clientName: "Aster House",
            members: [
              { user_id: "owner", role: "owner", profile: { full_name: "Riya Studio", email: null } },
            ],
            pendingInvitations: [],
            files: [
              {
                id: "f",
                name: "Reel 1, final.mp4",
                category: "deliverable",
                size_bytes: 88080384,
                created_at: "2026-12-06T10:00:00Z",
              },
            ],
            fileVersions: [],
            messages: [],
            contracts: [],
            proposals: [],
            invoices: [
              {
                id: "i",
                invoice_number: "RS-035",
                total_amount: 35000,
                currency: "INR",
                status: "partially_paid",
                public_token: "preview",
              },
            ],
            welcomeDocuments: [],
            activity: [],
            meetings: [],
            updates: [
              {
                id: "u",
                title: "Both reels delivered",
                body: "Finals are in Files.",
                update_type: "milestone",
                approval_status: "none",
                created_at: "2026-12-06T10:00:00Z",
              },
            ],
            timeByProject: [],
            tasks: [],
            lastSeenAt: null,
            welcomeVideoUrl: null,
            welcomeMessage: null,
            brandLogoUrl: null,
          } as any
        }
      />
    </div>
  ),
  profile: () => (
    <PublicProfileView
      displayName="Riya Studio"
      whiteLabel={false}
      enquiryForm={<PublicEnquiryForm slug="preview" />}
      profile={
        {
          role: "Short films and reels for brands that have something to say",
          brand_color: accent,
          public_bio: "I plan, shoot and edit short films from a small studio in Pune.",
          public_services: ["Reels and short films", "Podcast editing", "Campaign stills"],
          public_industries: ["Fashion", "Food"],
          public_location: "Pune",
          public_languages: ["English", "Hindi", "Marathi"],
          public_starting_rate: 20000,
          business_email: "riya@example.com",
          website: "riya.example.com",
        } as any
      }
      stats={
        {
          completed_projects: 14,
          verified_reviews: 2,
          average_rating: 4.5,
          repeat_clients: 3,
          total_project_value: 0,
          on_time_delivery_rate: null,
        } as any
      }
      portfolio={
        [
          { id: "1", title: "Winter launch", description: "Two reels for a fashion house" },
          { id: "2", title: "Product film", description: "A sixty-second film", category: "Film" },
          { id: "3", title: "Podcast, season 2", description: "Eight episodes, edited" },
        ] as any
      }
      reviews={
        [
          {
            id: "r",
            rating: 5,
            title: "On time, every time",
            body: "Clear about what was included from the first call.",
            client_name: "Aster House",
            created_at: "2026-11-20T10:00:00Z",
          },
        ] as any
      }
    />
  ),
};
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Development only: client-facing pages with made-up data. */
export default async function ClientPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { p = "invoice" } = await searchParams;
  const view = views[p];
  if (!view) notFound();
  return view();
}
