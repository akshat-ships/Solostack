/**
 * Domain types for the onboarding + business-identity surface.
 *
 * Row-level types live in `@/lib/supabase/types`. This file contains the
 * higher-level view-models the rest of the app speaks in.
 */

import type {
  BusinessType,
  OnboardingStep,
  UserProfileRow,
} from "@/lib/supabase/types";

export type { BusinessType, OnboardingStep };

/**
 * The flat business profile consumed by UI + actions.
 *
 * Mirrors the columns on `user_profiles` minus auth/audit columns. Use
 * `mapProfileRow()` from `./server.ts` to produce one from a Supabase row.
 */
export type Persona = "freelancer" | "agency" | "creator" | "services";

export interface BusinessProfile {
  userId: string;
  email: string;
  fullName: string;
  displayName: string | null;
  phone: string | null;
  role: string | null;
  bio: string | null;
  avatarPath: string | null;
  avatarUrl: string | null;
  legalName: string | null;
  businessName: string | null;
  businessType: BusinessType | null;
  businessEmail: string | null;
  businessPhone: string | null;
  website: string | null;
  logoPath: string | null;
  logoUrl: string | null;
  brandIconPath: string | null;
  brandIconUrl: string | null;
  brandColor: string | null;
  brandTagline: string | null;
  brandSignature: string | null;
  brandIntro: string | null;
  signatureType: "draw" | "type" | "upload" | null;
  signatureImageUrl: string | null;
  signatureTextValue: string | null;
  signatureFontFamily: string | null;
  signatureUpdatedAt: string | null;

  // GST identity
  gstRegistered: boolean;
  gstin: string | null;
  pan: string | null;
  /** Udyam registration for MSMED Act protection (Track 1.3). */
  udyamNumber: string | null;
  udyamCategory: "micro" | "small" | "medium" | null;
  msmeInterestInReminders: boolean;
  /** Reminder schedule: days from due date (Track 2.2). */
  reminderOffsets: number[];
  stateCode: string | null;

  // Address
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  postalCode: string | null;
  country: string;

  // Locale + invoice prefs
  defaultCurrency: string;
  timezone: string;
  invoicePrefix: string | null;
  invoiceNextNumber: number;
  invoiceNumberPadding: number;
  invoiceResetYearly: boolean;
  invoiceDefaultTaxMode: "intra" | "inter";
  invoiceDefaultGstRate: number;
  invoiceDefaultHsnSac: string | null;
  invoiceSendReminders: boolean;
  invoiceDefaultDueDays: number;
  invoiceDefaultNotes: string | null;
  invoiceDefaultTerms: string | null;
  notificationPreferences: NotificationPreferences;

  // Onboarding
  onboardingCompleted: boolean;
  onboardingCompletedAt: string | null;
  onboardingStep: OnboardingStep;
  /** First-run product tour completed/dismissed (per account). */
  tourCompleted: boolean;
  /** What kind of work they do (0116). Null = account predates the question. */
  persona: Persona | null;

  // Free-plan enforcement
  lifetimeClientsCreated: number;

  // Referral
  referralCode: string | null;

  // Public Profile
  publicSlug: string | null;
  publicProfileEnabled: boolean;
  publicBio: string | null;
  publicServices: string[] | null;
  publicIndustries: string[] | null;
  publicLocation: string | null;
  publicLanguages: string[] | null;
  publicAvailability: string | null;
  publicStartingRate: number | null;
  publicStartingRateCurrency: string | null;
  publicShowReviews: boolean;
  publicShowPortfolio: boolean;
  publicShowStats: boolean;
  publicCtaText: string | null;
  publicCtaAction: string | null;
  publicCustomDomain: string | null;
  publicSeoTitle: string | null;
  publicSeoDescription: string | null;
  publicOgImage: string | null;

  // Portfolio
  portfolio: PortfolioItem[];
}

export interface PortfolioItem {
  id: string;
  projectId: string | null;
  title: string;
  description: string | null;
  coverImageUrl: string | null;
  images: string[] | null;
  category: string | null;
  industry: string | null;
  budgetRange: string | null;
  duration: string | null;
  technologies: string[] | null;
  clientName: string | null;
  clientIndustry: string | null;
  testimonial: string | null;
  featured: boolean;
  sortOrder: number;
  published: boolean;
  createdAt: string;
}

export interface NotificationPreferences {
  emailInvoicePaid: boolean;
  emailInvoiceViewed: boolean;
  emailInvoiceOverdue: boolean;
  emailClientCreated: boolean;
  emailWeeklyDigest: boolean;
  emailProductUpdates: boolean;
  inAppPayments: boolean;
  inAppClientActivity: boolean;
  inAppContracts: boolean;
  notificationEmail: string;
  quietHours: "none" | "nights" | "weekends" | "both";
  batchNonUrgent: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  emailInvoicePaid: true,
  emailInvoiceViewed: true,
  emailInvoiceOverdue: true,
  emailClientCreated: false,
  emailWeeklyDigest: true,
  emailProductUpdates: false,
  inAppPayments: true,
  inAppClientActivity: true,
  inAppContracts: true,
  notificationEmail: "",
  quietHours: "none",
  batchNonUrgent: true,
};

function mapNotificationPreferences(
  raw: Record<string, unknown> | null | undefined,
  fallbackEmail: string,
): NotificationPreferences {
  const source = raw ?? {};
  const pickBoolean = (
    key: keyof NotificationPreferences,
    fallback: boolean,
  ) => (typeof source[key] === "boolean" ? source[key] as boolean : fallback);
  const quietHours =
    source.quietHours === "nights" ||
    source.quietHours === "weekends" ||
    source.quietHours === "both"
      ? source.quietHours
      : "none";

  return {
    emailInvoicePaid: pickBoolean("emailInvoicePaid", true),
    emailInvoiceViewed: pickBoolean("emailInvoiceViewed", true),
    emailInvoiceOverdue: pickBoolean("emailInvoiceOverdue", true),
    emailClientCreated: pickBoolean("emailClientCreated", false),
    emailWeeklyDigest: pickBoolean("emailWeeklyDigest", true),
    emailProductUpdates: pickBoolean("emailProductUpdates", false),
    inAppPayments: pickBoolean("inAppPayments", true),
    inAppClientActivity: pickBoolean("inAppClientActivity", true),
    inAppContracts: pickBoolean("inAppContracts", true),
    notificationEmail:
      typeof source.notificationEmail === "string" && source.notificationEmail
        ? source.notificationEmail
        : fallbackEmail,
    quietHours,
    batchNonUrgent: pickBoolean("batchNonUrgent", true),
  };
}

export function mapProfileRow(row: UserProfileRow): BusinessProfile {
  return {
    userId: row.id,
    email: row.email,
    fullName: row.full_name,
    displayName: row.display_name,
    phone: row.phone,
    role: row.role,
    bio: row.bio,
    avatarPath: row.avatar_url,
    avatarUrl: null,
    legalName: row.legal_name,
    businessName: row.business_name,
    businessType: row.business_type,
    businessEmail: row.business_email,
    businessPhone: row.business_phone,
    website: row.website,
    logoPath: row.logo_url,
    logoUrl: null,
    brandIconPath: row.brand_icon_url,
    brandIconUrl: null,
    brandColor: row.brand_color,
    brandTagline: row.brand_tagline,
    brandSignature: row.brand_signature,
    brandIntro: row.brand_intro,
    signatureType: row.signature_type,
    signatureImageUrl: row.signature_image_url,
    signatureTextValue: row.signature_text_value,
    signatureFontFamily: row.signature_font_family,
    signatureUpdatedAt: row.signature_updated_at,
    gstRegistered: row.gst_registered,
    gstin: row.gstin,
    pan: row.pan,
    udyamNumber: row.udyam_number ?? null,
    udyamCategory: row.udyam_category ?? null,
    msmeInterestInReminders: row.msme_interest_in_reminders ?? false,
    reminderOffsets: Array.isArray(row.reminder_offsets) ? row.reminder_offsets : [-3, -1, 1, 7, 14],
    stateCode: row.state_code,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    postalCode: row.postal_code,
    country: row.country,
    defaultCurrency: row.default_currency,
    timezone: row.timezone,
    invoicePrefix: row.invoice_prefix,
    invoiceNextNumber: row.invoice_next_number,
    invoiceNumberPadding: row.invoice_number_padding,
    invoiceResetYearly: row.invoice_reset_yearly,
    invoiceDefaultTaxMode: row.invoice_default_tax_mode,
    invoiceDefaultGstRate: row.invoice_default_gst_rate,
    invoiceDefaultHsnSac: row.invoice_default_hsn_sac ?? null,
    invoiceSendReminders: row.invoice_send_reminders,
    invoiceDefaultDueDays: row.invoice_default_due_days,
    invoiceDefaultNotes: row.invoice_default_notes,
    invoiceDefaultTerms: row.invoice_default_terms,
    notificationPreferences: mapNotificationPreferences(
      row.notification_preferences,
      row.business_email ?? row.email,
    ),
    onboardingCompleted: row.onboarding_completed,
    onboardingCompletedAt: row.onboarding_completed_at,
    onboardingStep: row.onboarding_step,
    tourCompleted:
      (row as { onboarding_tour_done?: boolean | null }).onboarding_tour_done ?? false,
    persona: row.persona ?? null,
    lifetimeClientsCreated: row.lifetime_clients_created,
    referralCode: row.referral_code ?? null,

    // Public Profile
    publicSlug: row.public_slug ?? null,
    publicProfileEnabled: row.public_profile_enabled ?? false,
    publicBio: row.public_bio ?? null,
    publicServices: row.public_services ?? null,
    publicIndustries: row.public_industries ?? null,
    publicLocation: row.public_location ?? null,
    publicLanguages: row.public_languages ?? null,
    publicAvailability: row.public_availability ?? null,
    publicStartingRate: row.public_starting_rate ?? null,
    publicStartingRateCurrency: row.public_starting_rate_currency ?? "INR",
    publicShowReviews: row.public_show_reviews ?? true,
    publicShowPortfolio: row.public_show_portfolio ?? true,
    publicShowStats: row.public_show_stats ?? true,
    publicCtaText: row.public_cta_text ?? "Start a project",
    publicCtaAction: row.public_cta_action ?? "enquiry",
    publicCustomDomain: row.public_custom_domain ?? null,
    publicSeoTitle: row.public_seo_title ?? null,
    publicSeoDescription: row.public_seo_description ?? null,
    publicOgImage: row.public_og_image ?? null,

    // Portfolio (will be populated separately via API)
    portfolio: [],
  };
}

export const BUSINESS_TYPE_OPTIONS: { value: BusinessType; label: string }[] = [
  { value: "individual",       label: "Individual / Freelancer" },
  { value: "sole_proprietor",  label: "Sole proprietor" },
  { value: "partnership",      label: "Partnership" },
  { value: "llp",              label: "LLP" },
  { value: "private_limited",  label: "Private limited" },
  { value: "other",            label: "Other" },
];
