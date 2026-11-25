/**
 * Legal sources behind every rule in this folder.
 *
 * Stackivo ships these rules WITHOUT a CA review (decision 25 Nov 2026), so
 * each rule points at where it came from. When sources disagree, the rule is
 * marked `disputed` and the product shows it as a guide the user can
 * override, never as an enforced value.
 *
 * Verified: 25 Nov 2026.
 */
export const SOURCES = {
  ita2025: {
    title: "Income-tax Act, 2025 in force from 1 Apr 2026 (Income-tax Rules, 2026, G.S.R. 198(E))",
    url: "https://www.zoho.com/in/books/academy/taxes-and-compliance/income-tax-act-tds-tcs-updates-india.html",
  },
  itdTdsFaq: {
    title: "Income Tax Department FAQ: quote section 393 for payments on/after 1 Apr 2026",
    url: "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/tax-payments-faq",
  },
  tdsRates2026: {
    title: "TDS rate chart, tax year 2026-27 (section 393 tables)",
    url: "https://taxguru.in/income-tax/income-tax-act-2025-tds-rates-thresholds-compliance-ty-2026-27.html",
  },
  tdsThresholdDispute: {
    title: "One source still lists ₹30,000 for professional fees",
    url: "https://taxguru.in/?p=1044146",
  },
  msmed: {
    title: "MSMED Act ss. 15-16; s. 43B(h) now s. 37(2)(g) of the 2025 Act; MSMED (Amendment) Act 2026 keeps 15/45 days",
    url: "https://taxguru.in/?p=1100917",
  },
  bankRate: {
    title: "RBI policy, 7 Oct 2026: repo 5.50%, bank rate 5.75%",
    url: "https://www.bankbazaar.com/finance-tools/emi-calculator/monetary-policy.html",
  },
  creditNote: {
    title: "CGST Act s. 34: credit notes; reporting deadline",
    url: "https://cleartax.in/s/credit-note",
  },
  creditNoteDispute: {
    title: "One source still gives September as the reporting deadline",
    url: "https://tallysolutions.com/gst/credit-note-under-gst/",
  },
  tdsExcludesGst: {
    title: "CBDT Circular 23/2017: TDS on the value excluding GST when GST is shown separately (NOT re-verified on 25 Nov 2026; confirm)",
    url: "https://incometaxindia.gov.in/communications/circular/circular23_2017.pdf",
  },
  gstReturnDates: {
    title: "GSTR-1: 11th monthly / 13th after the quarter (QRMP); GSTR-3B: 20th monthly / 22nd (Category X) or 24th (Category Y) after the quarter. Extensions are notified often — check the GST portal.",
    url: "https://cleartax.in/s/gst-returns",
  },
  gstThresholds: {
    title: "GST registration: ₹20 lakh aggregate turnover for services (₹10 lakh in special-category states); inter-state taxable services need registration only above the threshold",
    url: "https://cleartax.in/s/gst-registration",
  },
  benefitTds: {
    title: "TDS on benefits/perquisites: old s. 194R, now s. 393(1) Table Sl. 8(iv) of the Income-tax Act 2025 — 10% above ₹20,000 a year from one provider",
    url: "https://blog.tdsman.com/2026/05/tds-on-benefit-or-perquisite-section-3931-194r/",
  },
  barterGst: {
    title: "GST on barter: both legs are supplies; value at open market value (CGST Rule 27)",
    url: "https://taxclue.in/blog/barter-and-non-monetary-consideration-under-gst",
  },
  rule46: {
    title: "CGST Rule 46: invoice serial ≤ 16 characters, unique per financial year; e-invoicing above ₹5 crore",
    url: "https://www.mastersindia.co/blog/gst-invoice-e-invoice-credit-note-debit-note-guide/",
  },
} as const;

export type SourceKey = keyof typeof SOURCES;
