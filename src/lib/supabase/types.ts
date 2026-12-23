/**
 * Supabase generated database types.
 *
 * Regenerate with:
 *   npx supabase gen types typescript --project-id <ref> > src/lib/supabase/types.ts
 *
 * Until that command is run against a real project, this file provides a
 * minimal hand-written shape that matches the schema in
 * `supabase/migrations/`. Keep it in sync with the migration files so
 * typed Supabase calls compile before the first codegen run.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// --- Enum-like string unions ------------------------------------------------

export type ProjectStatusRow =
  | "lead"
  | "planning"
  | "proposal_sent"
  | "contract_sent"
  | "active"
  | "waiting_on_client"
  | "revision"
  | "review"
  | "invoiced"
  | "paid"
  | "on_hold"
  | "completed"
  | "cancelled"
  | "archived";

export interface ProjectStatusHistoryRow {
  id: string;
  project_id: string;
  user_id: string;
  from_status: ProjectStatusRow | null;
  to_status: ProjectStatusRow;
  note: string | null;
  changed_by: string | null;
  created_at: string;
}

export type InvoiceStatusRow =
  | "draft"
  | "sent"
  | "viewed"
  | "paid"
  | "overdue"
  | "partially_paid"
  | "cancelled";

export type ContractStatusRow =
  | "draft"
  | "sent"
  | "viewed"
  | "signed"
  | "declined"
  | "expired";

export type ContractKindRow = "proposal" | "contract";

export type ProposalStatusRow =
  | "draft"
  | "sent"
  | "viewed"
  | "accepted"
  | "declined"
  | "expired"
  | "converted";

export type InvoiceTaxMode = "non_gst" | "cgst_sgst" | "igst";

export type InvoiceClassificationRow = "standard" | "b2c" | "b2b";

export type ActivityEntityType =
  | "project"
  | "client"
  | "proposal"
  | "invoice"
  | "contract"
  | "welcome_document"
  | "time_entry"
  | "file"
  | "system"
  | "recurring_invoice"
  | "organization";

export type SubscriptionStatusRow =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "paused"
  | "expired";

export type SubscriptionPlanRow = "free" | "pro" | "business";

// --- Organization / Team enums ----------------------------------------------

export type OrgRole = "owner" | "admin" | "member" | "viewer" | "accountant";
export type ProjectMemberRole = "lead" | "member" | "viewer";

// --- Table row types --------------------------------------------------------

export type BusinessType =
  | "individual"
  | "sole_proprietor"
  | "partnership"
  | "llp"
  | "private_limited"
  | "other";

export type OnboardingStep =
  | "business"
  | "gst"
  | "invoice"
  | "signature"
  | "first_client"
  | "done";

export type AccountTypeRow = "freelancer" | "portal_client";

export interface UserProfileRow {
  id: string;
  full_name: string;
  email: string;
  account_type: AccountTypeRow;
  avatar_url: string | null;
  display_name: string | null;
  phone: string | null;
  role: string | null;
  bio: string | null;
  company_name: string | null;
  gst_number: string | null;
  business_email: string | null;
  business_phone: string | null;
  website: string | null;
  logo_url: string | null;
  brand_icon_url: string | null;
  brand_color: string | null;
  brand_tagline: string | null;
  brand_signature: string | null;
  brand_intro: string | null;
  signature_type: "draw" | "type" | "upload" | null;
  signature_image_url: string | null;
  signature_text_value: string | null;
  signature_font_family: string | null;
  signature_updated_at: string | null;
  // Business identity (added in 0005)
  legal_name: string | null;
  business_name: string | null;
  business_type: BusinessType | null;
  gst_registered: boolean;
  gstin: string | null;
  pan: string | null;
  /** 0105: Udyam registration (MSMED Act protection). */
  udyam_number: string | null;
  udyam_category: "micro" | "small" | "medium" | null;
  msme_interest_in_reminders: boolean;
  /** 0107: GST return frequency; null = not set. */
  gst_filing_frequency: "monthly" | "quarterly" | null;
  /** 0112: reminder days relative to due date. */
  reminder_offsets: number[] | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state_code: string | null;
  postal_code: string | null;
  country: string;
  default_currency: string;
  timezone: string;
  // Invoice preferences
  invoice_prefix: string | null;
  invoice_next_number: number;
  invoice_number_padding: number;
  invoice_reset_yearly: boolean;
  invoice_default_tax_mode: "intra" | "inter";
  invoice_default_hsn_sac: string | null;
  invoice_default_gst_rate: number;
  invoice_send_reminders: boolean;
  invoice_default_due_days: number;
  invoice_default_notes: string | null;
  invoice_default_terms: string | null;
  notification_preferences: Record<string, unknown>;
  // Onboarding state
  onboarding_completed: boolean;
  onboarding_completed_at: string | null;
  onboarding_step: OnboardingStep;
  /** 0116: what kind of work they do; null for pre-0116 accounts. */
  persona: "freelancer" | "agency" | "creator" | "services" | null;
  // Free-plan enforcement
  lifetime_clients_created: number;
  // Per-user Razorpay credentials for client-invoice payments (added in 0023).
  // DEPRECATED in 0027 — kept only for historic data. New code must NOT read
  // or write these. The two-option model in 0027 supersedes this.
  razorpay_key_id: string | null;
  razorpay_account_status:
    | "unverified"
    | "connected"
    | "invalid"
    | "revoked";
  razorpay_test_mode: boolean;
  razorpay_connected_at: string | null;
  razorpay_last_verified_at: string | null;
  // Three-option payment-method config (0027 + updated in 0034).
  // `null` means the freelancer hasn't picked a method yet.
  payment_method_type: "stackivo_managed" | "upi_smart" | "upi_manual" | null;
  payment_method_configured_at: string | null;
  payout_account_holder_name: string | null;
  payout_bank_account_number: string | null;
  payout_bank_ifsc: string | null;
  payout_bank_name: string | null;
  payout_upi_vpa: string | null;
  // Added in 0034: Razorpay Payouts / Smart Collect
  payout_pan: string | null;
  razorpay_contact_id: string | null;
  razorpay_fund_account_id: string | null;
  fee_passthrough_enabled: boolean;
  fee_passthrough_percent: number | null;
  lut_number: string | null;
  // Referral system (added in 0035)
  referral_code: string;
  referred_by: string | null;
  referral_count: number;
  created_at: string;
  updated_at: string;

  // Public Profile (added in 0094)
  public_slug: string | null;
  public_profile_enabled: boolean;
  public_bio: string | null;
  public_services: string[] | null;
  public_industries: string[] | null;
  public_location: string | null;
  public_languages: string[] | null;
  public_availability: string | null;
  public_starting_rate: number | null;
  public_starting_rate_currency: string | null;
  public_show_reviews: boolean;
  public_show_portfolio: boolean;
  public_show_stats: boolean;
  public_cta_text: string | null;
  public_cta_action: string | null;
  public_custom_domain: string | null;
  public_seo_title: string | null;
  public_seo_description: string | null;
  public_og_image: string | null;
}

// --- 0027 + 0034: receipts + manual confirmations --------------------------

export type PaymentMethodType = "stackivo_managed" | "upi_smart" | "upi_manual";

export type PayoutStatus =
  | "not_applicable"
  | "pending"
  | "processing"
  | "transferred"
  | "failed";

export interface InvoiceReceiptRow {
  id: string;
  invoice_id: string;
  user_id: string;
  receipt_number: string;
  payment_method: PaymentMethodType;
  amount: number;
  currency: string;
  paid_at: string;
  payer_name: string | null;
  payer_email: string | null;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

export interface InvoiceManualConfirmationRow {
  id: string;
  invoice_id: string;
  user_id: string;
  confirmed_by_user_id: string;
  amount: number;
  currency: string;
  paid_at: string;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

export interface InvoicePaymentRow {
  id: string;
  invoice_id: string;
  user_id: string;
  source: "manual" | "razorpay" | "webhook" | "import";
  method:
    | "upi"
    | "bank"
    | "wire"
    | "wise"
    | "paypal"
    | "stripe"
    | "razorpay"
    | "cash"
    | "other";
  amount: number;
  /** 0104: TDS the client deducted with this payment (settles the invoice too). */
  tds_amount: number;
  currency: string;
  received_amount: number;
  received_currency: string;
  fx_rate_to_invoice: number;
  inr_equivalent: number | null;
  paid_at: string;
  reference: string | null;
  proof_url: string | null;
  notes: string | null;
  receipt_id: string | null;
  metadata: Json;
  created_at: string;
}

export interface AutomationRecipeRow {
  id: string;
  user_id: string;
  trigger_key: string;
  name: string;
  description: string;
  enabled: boolean;
  config: Json;
  created_at: string;
  updated_at: string;
}

export interface AutomationSuggestionRow {
  id: string;
  user_id: string;
  recipe_id: string | null;
  trigger_key: string;
  entity_type: string | null;
  entity_id: string | null;
  title: string;
  description: string | null;
  prompt: string;
  status: "pending" | "approved" | "dismissed" | "expired";
  metadata: Json;
  created_at: string;
  acted_at: string | null;
  expires_at: string | null;
}

export interface AutomationRunRow {
  id: string;
  user_id: string;
  recipe_id: string | null;
  trigger_key: string;
  dedupe_key: string | null;
  status:
    | "queued"
    | "running"
    | "waiting_for_approval"
    | "succeeded"
    | "failed"
    | "cancelled";
  entity_type: string | null;
  entity_id: string | null;
  reason: string;
  inputs: Json;
  results: Json;
  error: string | null;
  retry_count: number;
  last_error: string | null;
  started_at: string | null;
  finished_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface IvoConversationRow {
  id: string;
  user_id: string;
  title: string | null;
  status: "active" | "archived";
  current_mode:
    | "general"
    | "invoice"
    | "contract"
    | "proposal"
    | "welcome_document"
    | "client"
    | "project"
    | "time_entry"
    | "meeting"
    | "support";
  workflow_state: Json;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface IvoMemoryRow {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface IvoPreparedActionRow {
  id: string;
  user_id: string;
  kind:
    | "payment_reminder"
    | "due_soon_reminder"
    | "proposal_followup"
    | "contract_followup"
    | "lead_reply"
    | "project_followup";
  dedupe_key: string;
  title: string;
  description: string;
  subject: string;
  body: string;
  recipient_name: string | null;
  recipient_email: string | null;
  entity_type: string | null;
  entity_id: string | null;
  href: string | null;
  tone: "info" | "warning" | "danger";
  status: "ready" | "approved" | "dismissed";
  created_at: string;
  updated_at: string;
}

export interface IvoMessageRow {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "user" | "assistant" | "system" | "tool";
  kind: "text" | "question" | "picker" | "preview" | "confirmation" | "result" | "error";
  content: string | null;
  payload: Json;
  client_message_id: string | null;
  created_at: string;
}

export interface IvoRunRow {
  id: string;
  conversation_id: string | null;
  user_id: string;
  operation: string;
  request_key: string | null;
  provider: string | null;
  model: string | null;
  status: "running" | "succeeded" | "failed" | "cancelled";
  outcome: string | null;
  error_code: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  metadata: Json;
  started_at: string;
  finished_at: string | null;
  created_at: string;
}

export interface IvoActionAttemptRow {
  id: string;
  conversation_id: string | null;
  run_id: string | null;
  user_id: string;
  tool_key: string;
  idempotency_key: string;
  approval_state: "not_required" | "required" | "approved" | "rejected";
  status: "proposed" | "executing" | "succeeded" | "failed" | "cancelled";
  input_summary: Json;
  output_summary: Json;
  entity_type: string | null;
  entity_id: string | null;
  error_code: string | null;
  created_at: string;
  updated_at: string;
}

export type RecurringFrequency = "weekly" | "monthly" | "quarterly" | "yearly";
export type RecurringInvoiceStatusOnCreate = "draft" | "sent";

export interface RecurringInvoiceRow {
  id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  frequency: RecurringFrequency;
  interval: number;
  day_of_month: number | null;
  day_of_week: number | null;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  invoice_prefix: string | null;
  invoice_number_padding: number | null;
  currency: string;
  issue_date_offset: number;
  due_date_offset: number;
  status_on_create: RecurringInvoiceStatusOnCreate;
  discount: number;
  notes: string | null;
  terms: string | null;
  hsn_sac: string | null;
  gst_rate: number;
  items: Json;
  last_generated_at: string | null;
  next_generation_at: string | null;
  generation_count: number;
  is_active: boolean;
  paused_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientRow {
  id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  company_name: string | null;
  business_name: string | null;
  gst_registered: boolean;
  gst_number: string | null;
  state_code: string | null;
  address: string | null;
  billing_address: string | null;
  notes: string | null;
  country: string;
  currency: string;
  locale: string | null;
  is_foreign: boolean;
  needs_review: boolean;
  /** 0104: this client deducts TDS from payments. */
  tds_applicable: boolean;
  tds_kind: "professional" | "technical";
  /** Rate the client actually applies, when it differs (e.g. lower-deduction certificate). */
  tds_rate_override: number | null;
  /** 0112 */
  reminders_paused: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectRow {
  id: string;
  user_id: string;
  client_id: string | null;
  proposal_id: string | null;
  name: string;
  description: string | null;
  status: ProjectStatusRow;
  start_date: string | null;
  due_date: string | null;
  billing_enabled: boolean;
  hourly_rate: number;
  created_at: string;
  updated_at: string;
}

export interface LeadFormRow {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  title: string;
  description: string | null;
  brand_color: string;
  active: boolean;
  fields: Json;
  created_at: string;
  updated_at: string;
}

export interface LeadSubmissionRow {
  id: string;
  form_id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  name: string;
  email: string;
  company: string | null;
  phone: string | null;
  project_summary: string;
  budget: string | null;
  timeline: string | null;
  answers: Json;
  ivo_prompt: string;
  status: "new" | "reviewed" | "converted" | "archived";
  source_url: string | null;
  created_at: string;
}

export type DocumentTemplateTypeRow =
  | "proposal"
  | "contract"
  | "welcome_doc"
  | "invoice_note"
  | "email";

export interface DocumentTemplateRow {
  id: string;
  user_id: string;
  template_type: DocumentTemplateTypeRow;
  title: string;
  description: string | null;
  category: string;
  content: Json;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/** 0111: client-reported payment awaiting the freelancer's confirmation (Track 2.1). */
/** 0114: a proposal's payment schedule row (Track 2.4). */
export interface PaymentMilestoneRow {
  id: string;
  organization_id: string | null;
  user_id: string;
  proposal_id: string;
  project_id: string | null;
  position: number;
  label: string;
  percent: number | null;
  fixed_amount: number | null;
  is_balance: boolean;
  on_acceptance: boolean;
  /** Pre-GST amount, frozen when the client accepts. */
  amount: number | null;
  status: "scheduled" | "invoiced" | "cancelled";
  invoice_id: string | null;
  invoiced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentClaimRow {
  id: string;
  organization_id: string | null;
  invoice_id: string;
  user_id: string;
  amount: number;
  currency: string;
  paid_on: string;
  method: "upi" | "bank_transfer" | "cheque" | "cash" | "card" | "other";
  reference: string | null;
  payer_name: string | null;
  note: string | null;
  status: "pending" | "confirmed" | "rejected";
  decided_at: string | null;
  decided_by: string | null;
  reject_reason: string | null;
  ledger_id: string | null;
  created_at: string;
}

/** 0110: barter / paid-in-kind deal (Track 1.7). */
export interface BarterDealRow {
  id: string;
  organization_id: string | null;
  user_id: string;
  client_id: string | null;
  brand_name: string;
  received_on: string;
  kind: "product" | "service" | "travel" | "voucher" | "event" | "other";
  description: string;
  deliverables: string | null;
  fair_value: number;
  kept: boolean;
  returned_on: string | null;
  tds_amount: number;
  invoice_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/** 0106: GST credit note against an issued invoice (Track 1.4). */
export interface CreditNoteRow {
  id: string;
  organization_id: string | null;
  user_id: string;
  invoice_id: string;
  client_id: string | null;
  credit_note_number: string;
  financial_year: string;
  issue_date: string;
  reason: "deficiency" | "post_sale_discount" | "rate_correction" | "cancellation" | "return" | "other";
  reason_note: string | null;
  gst_adjusted: boolean;
  currency: string;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  tax_total: number;
  total_amount: number;
  status: "issued" | "cancelled";
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceRow {
  id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  proposal_id: string | null;
  invoice_number: string;
  issue_date: string;
  due_date: string;
  subtotal: number;
  discount_amount: number;
  gst_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_amount: number;
  currency: string;
  fx_rate_to_inr: number;
  inr_equivalent: number | null;
  is_export: boolean;
  status: InvoiceStatusRow;
  tax_mode: InvoiceTaxMode;
  classification: InvoiceClassificationRow;
  seller_state_code: string | null;
  client_state_code: string | null;
  footer_note: string | null;
  hsn_sac: string | null;
  payment_link: string | null;
  payment_status: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  payment_amount: number | null;
  payment_recorded_at: string | null;
  // Which collection flow produced the payment (0027). Distinct from the
  // free-form `payment_method` column kept from 0013 for legacy reasons.
  payment_method_used: PaymentMethodType | null;
  // Smart Collect fields (0034)
  smart_collect_virtual_account_id: string | null;
  smart_collect_vpa: string | null;
  smart_collect_expires_at: string | null;
  // Fee passthrough line item (0034)
  fee_passthrough_amount: number | null;
  notes: string | null;
  terms: string | null;
  public_token: string | null;
  sent_at: string | null;
  viewed_at: string | null;
  paid_at: string | null;
  // TDS snapshot + tracking (0104). Estimates; the client deducts TDS.
  tds_applicable: boolean;
  tds_kind: "professional" | "technical" | null;
  tds_rate_pct: number | null;
  tds_section: string | null;
  tds_expected_amount: number;
  tds_deducted_amount: number;
  tds_certificate_status: "not_applicable" | "pending" | "received";
  tds_certificate_ref: string | null;
  tds_certificate_received_at: string | null;
  // MSMED Act snapshot (0105).
  msme_applicable: boolean;
  msme_udyam_number: string | null;
  msme_due_date: string | null;
  /** 0106: sum of issued credit notes (kept by trigger). */
  credited_amount: number;
  /** 0112: reminders */
  reminders_paused: boolean;
  reminder_last_offset: number | null;
  reminder_last_sent_at: string | null;
  reminder_count: number;
  created_at: string;
  updated_at: string;
}

export type DeliveryKind =
  | "invoice_sent"
  | "invoice_reminder"
  | "invoice_viewed"
  | "invoice_paid"
  | "contract_sent"
  | "contract_signed"
  | "contract_declined"
  | "proposal_sent"
  | "welcome_document_sent"
  | "welcome_document_acknowledged"
  | "portal_invite"
  | "portal_digest"
  | "portal_update"
  | "portal_meeting"
  | "portal_file"
  | "questionnaire_sent"
  | "meeting_reminder"
  | "review_request"
  | "org_invite"
  | "payment_claim"
  | "payment_claim_rejected"
  | "custom";

export type DeliveryChannel = "email" | "sms" | "inapp";

export type DeliveryStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "opened"
  | "clicked"
  | "bounced"
  | "failed"
  | "suppressed";

export interface DeliveryLogRow {
  id: string;
  user_id: string;
  kind: DeliveryKind;
  channel: DeliveryChannel;
  entity_type:
    | "invoice"
    | "contract"
    | "welcome_document"
    | "client"
    | "portal"
    | "questionnaire"
    | "meeting"
    | "system";
  entity_id: string | null;
  to_email: string | null;
  subject: string | null;
  status: DeliveryStatus;
  provider: string;
  provider_message_id: string | null;
  error: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  opened_at: string | null;
  bounced_at: string | null;
  metadata: Json;
  created_at: string;
  updated_at: string;
  idempotency_key: string | null;
}

export type EmailSuppressionReason =
  | "hard_bounce"
  | "soft_bounce_repeat"
  | "complaint"
  | "unsubscribe"
  | "invalid"
  | "manual";

export interface EmailSuppressionRow {
  email: string;
  reason: EmailSuppressionReason;
  triggered_by_user_id: string | null;
  provider: string;
  provider_message_id: string | null;
  metadata: Json;
  created_at: string;
  updated_at: string;
}

export type SecurityEventKind =
  | "auth_login_failed"
  | "auth_signup_failed"
  | "auth_signup_duplicate"
  | "auth_ratelimit_tripped"
  | "rate_limit_tripped"
  | "auth_password_reset_requested"
  | "auth_password_changed"
  | "consent_recorded"
  | "account_deletion_requested"
  | "account_deletion_cancelled"
  | "account_purged"
  | "rls_guard_miss"
  | "webhook_signature_invalid"
  | "webhook_replay_detected"
  | "storage_prefix_mismatch"
  | "cron_monitor_alert"
  | "suppression_hit"
  | "other";

export type SecurityEventSeverity = "info" | "warn" | "alert";

export interface SecurityEventRow {
  id: string;
  kind: SecurityEventKind;
  severity: SecurityEventSeverity;
  user_id: string | null;
  ip: string | null;
  user_agent: string | null;
  metadata: Json;
  request_id: string | null;
  created_at: string;
}

// --- Founder Console (admin) ----------------------------------------------

export type AdminActionTargetType =
  | "user"
  | "subscription"
  | "coupon"
  | "invoice"
  | "contract"
  | "file"
  | "email"
  | "notification"
  | "security_event"
  | "settings"
  | "query"
  | "system"
  | "support_ticket";

export interface AdminActionRow {
  id: string;
  actor_id: string | null;
  kind: string;
  target_type: AdminActionTargetType;
  target_id: string | null;
  success: boolean;
  duration_ms: number;
  metadata: Json;
  request_id: string | null;
  created_at: string;
}

export type AdminNoteTargetType =
  | "user"
  | "subscription"
  | "invoice"
  | "contract"
  | "file"
  | "email";

export interface AdminNoteRow {
  id: string;
  actor_id: string | null;
  target_type: AdminNoteTargetType;
  target_id: string;
  body: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlatformSettingRow {
  key: string;
  value: Json;
  updated_by: string | null;
  updated_at: string;
}

/**
 * Read-only denormalized view powering /admin/users list + detail.
 * Matches the columns in the `admin_user_overview` view defined in
 * migration 0019.
 */
export interface AdminUserOverviewRow {
  id: string;
  full_name: string;
  email: string;
  account_type: AccountTypeRow;
  avatar_url: string | null;
  company_name: string | null;
  country: string;
  signed_up_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  banned_until: string | null;
  plan: SubscriptionPlanRow | null;
  subscription_status: SubscriptionStatusRow | null;
  current_period_end: string | null;
  invoice_count: number;
  client_count: number;
  total_revenue_paise: number;
  suppression_count: number;
}

export interface InvoiceItemRow {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  amount: number;
  position: number;
  created_at: string;
}

export interface QuestionnaireRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  questions: Json;
  active: boolean;
  public_layout: "guided" | "classic";
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuestionnaireSendRow {
  id: string;
  user_id: string;
  questionnaire_id: string | null;
  client_id: string | null;
  project_id: string | null;
  title: string;
  questions: Json;
  responses: Json;
  status: string;
  public_layout: "guided" | "classic";
  public_token: string;
  idempotency_key: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  revoked_at: string | null;
}

export interface QuestionnaireTemplateRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  questions: Json;
  created_at: string;
  updated_at: string;
}

export interface QuestionnaireResponseRow {
  id: string;
  user_id: string;
  send_id: string;
  questionnaire_id: string | null;
  client_id: string | null;
  project_id: string | null;
  submission_key: string;
  questions: Json;
  responses: Json;
  respondent_name: string | null;
  respondent_email: string | null;
  sheets_sync_status: string;
  sheets_sync_error: string | null;
  sheets_synced_at: string | null;
  submitted_at: string;
  created_at: string;
}

export interface QuestionnaireSheetIntegrationRow {
  id: string;
  user_id: string;
  questionnaire_id: string;
  spreadsheet_id: string;
  spreadsheet_url: string;
  sheet_title: string;
  sheet_id: number;
  format_version: number;
  columns: Json;
  active: boolean;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface CalendarConnectionRow {
  user_id: string;
  provider: string;
  google_email: string | null;
  access_token: string | null;
  refresh_token: string | null;
  token_expiry: string | null;
  scope: string | null;
  /** Opt-in: route client-facing document email through this Gmail account. */
  send_as_gmail: boolean;
  created_at: string;
  updated_at: string;
}

export interface SchedulingSettingsRow {
  user_id: string;
  timezone: string;
  working_hours: Json;
  buffer_minutes: number;
  min_notice_hours: number;
  slot_interval_minutes: number;
  created_at: string;
  updated_at: string;
}

export type MeetingStatus =
  | "proposed"
  | "confirmed"
  | "cancelled"
  | "completed";

export interface MeetingRow {
  id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  proposal_id: string | null;
  contract_id: string | null;
  topic: string;
  notes: string | null;
  duration_minutes: number;
  timezone: string;
  proposed_slots: Json;
  scheduled_at: string | null;
  meet_link: string | null;
  /** Agenda / outcomes the freelancer keeps private. Never shown to clients. */
  private_notes: string | null;
  /** Google Calendar event id, so the event can be updated or removed later. */
  google_event_id: string | null;
  /** Video provider choice (0079). Only google_meet is produced today. */
  video_provider: string | null;
  location: string | null;
  status: MeetingStatus;
  mode: string;
  public_token: string;
  created_at: string;
  updated_at: string;
}

export interface ContractRow {
  id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  proposal_id: string | null;
  kind: ContractKindRow;
  title: string;
  content: string | null;
  status: ContractStatusRow;
  public_token: string | null;
  signed_at: string | null;
  sent_at: string | null;
  viewed_at: string | null;
  declined_at: string | null;
  expires_at: string | null;
  currency: string;
  value_amount: number | null;
  fx_rate_to_inr: number;
  inr_equivalent: number | null;
  created_at: string;
  updated_at: string;
  signature_type: "draw" | "type" | "upload" | null;
  signature_image_url: string | null;
  signature_text_value: string | null;
  signature_font_family: string | null;
  signature_metadata: Json | null;
  pdf_snapshot_url: string | null;
  pdf_snapshot_hash: string | null;
}

export interface ContractSignatureRow {
  id: string;
  contract_id: string;
  user_id: string;
  signature_type: "draw" | "type" | "upload";
  signature_image_url: string | null;
  signature_text_value: string | null;
  signature_font_family: string | null;
  legal_name: string;
  signed_ip: string | null;
  signed_user_agent: string | null;
  signed_device: Json | null;
  signed_at: string;
  pdf_snapshot_url: string | null;
  pdf_snapshot_hash: string | null;
  metadata: Json | null;
  created_at: string;
}

export interface ProposalRow {
  id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  title: string;
  status: ProposalStatusRow;
  currency: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  valid_until: string | null;
  scope: string | null;
  deliverables: string | null;
  timeline: string | null;
  terms: string | null;
  public_token: string;
  sent_at: string | null;
  viewed_at: string | null;
  accepted_at: string | null;
  declined_at: string | null;
  converted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProposalItemRow {
  id: string;
  proposal_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TimeEntryRow {
  id: string;
  user_id: string;
  project_id: string | null;
  client_id: string | null;
  description: string | null;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  billable: boolean;
  hourly_rate: number;
  amount: number;
  tags: string[];
  invoice_id: string | null;
  invoiced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityEventRow {
  id: string;
  user_id: string;
  organization_id?: string | null;
  kind: string;
  entity_type: ActivityEntityType;
  entity_id: string | null;
  title: string;
  message: string | null;
  metadata: Json;
  created_at: string;
}

/** public.api_keys (0101_org_api_keys_webhooks_activity.sql) */
export interface ApiKeyRow {
  id: string;
  organization_id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  scopes: string[];
  last_used_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/** public.webhooks (0101_org_api_keys_webhooks_activity.sql) */
export interface WebhookRow {
  id: string;
  organization_id: string;
  url: string;
  events: string[];
  status: "active" | "inactive" | "failed";
  secret: string;
  secret_prefix: string;
  last_triggered_at: string | null;
  failure_count: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FileRow {
  id: string;
  user_id: string;
  project_id: string | null;
  file_name: string;
  storage_path: string;
  file_size: number;
  mime_type: string | null;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string | null;
  read: boolean;
  created_at: string;
}

export type BillingCycle = "monthly" | "yearly";

export interface SubscriptionRow {
  id: string;
  user_id: string;
  organization_id?: string | null;
  plan: SubscriptionPlanRow;
  status: SubscriptionStatusRow;
  razorpay_subscription_id: string | null;
  razorpay_customer_id: string | null;
  razorpay_plan_id: string | null;
  billing_cycle: BillingCycle;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  ended_at: string | null;
  last_payment_at: string | null;
  next_charge_at: string | null;
  grace_period_ends_at: string | null;
  coupon_id: string | null;
  coupon_code: string | null;
  coupon_discount_amount: number;
  checkout_amount: number | null;
  checkout_currency: string;
  metadata: Json;
  created_at: string;
  updated_at: string;
}

export interface BillingPaymentRow {
  id: string;
  user_id: string;
  subscription_row_id: string | null;
  razorpay_payment_id: string;
  razorpay_order_id: string | null;
  razorpay_subscription_id: string | null;
  razorpay_invoice_id: string | null;
  amount: number;
  currency: string;
  status: string;
  method: string | null;
  card_last4: string | null;
  card_network: string | null;
  description: string | null;
  error_code: string | null;
  error_description: string | null;
  coupon_id: string | null;
  coupon_code: string | null;
  discount_amount: number;
  captured_at: string | null;
  receipt_url: string | null;
  metadata: Json;
  created_at: string;
}

export interface BillingEventRow {
  id: string;
  event_id: string;
  event_type: string;
  user_id: string | null;
  payload: Json;
  processed_at: string | null;
  error: string | null;
  created_at: string;
}

export type BillingCouponDiscountType = "percent" | "amount";
export type BillingCouponGrantType = "discount" | "free_access";
export type BillingCouponPlanScope = "all" | "pro" | "business";
export type BillingCouponCycleScope = "all" | "monthly" | "yearly";
export type BillingCouponRedemptionStatus = "created" | "applied" | "paid" | "void";

export interface BillingCouponRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  grant_type: BillingCouponGrantType;
  grant_duration_days: number | null;
  discount_type: BillingCouponDiscountType;
  discount_value: number;
  applies_to_plan: BillingCouponPlanScope;
  applies_to_cycle: BillingCouponCycleScope;
  max_redemptions: number | null;
  max_redemptions_per_user: number;
  redeem_count: number;
  starts_at: string | null;
  expires_at: string | null;
  active: boolean;
  metadata: Json;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BillingCouponRedemptionRow {
  id: string;
  coupon_id: string;
  user_id: string;
  subscription_row_id: string | null;
  razorpay_subscription_id: string | null;
  razorpay_plan_id: string | null;
  plan: Exclude<SubscriptionPlanRow, "free">;
  billing_cycle: BillingCycle;
  subtotal_amount: number;
  discount_amount: number;
  final_amount: number;
  currency: string;
  status: BillingCouponRedemptionStatus;
  metadata: Json;
  created_at: string;
  paid_at: string | null;
}

export interface UsageCounterRow {
  id: string;
  user_id: string;
  metric: string;
  period_start: string;
  period_end: string;
  count: number;
  updated_at: string;
}

export interface InvoicePaymentAttemptRow {
  id: string;
  invoice_id: string;
  user_id: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "failed" | "refunded";
  error_code: string | null;
  error_description: string | null;
  payload: Json | null;
  // Added in 0027.
  payment_method: PaymentMethodType;
  payout_status: PayoutStatus;
  payout_reference: string | null;
  payout_transferred_at: string | null;
  created_at: string;
}

export interface PaymentConnectionRow {
  id: string;
  user_id: string;
  provider: string;
  label: string | null;
  kind: "link" | "handle";
  value: string;
  instructions: string | null;
  is_default: boolean;
  status: "active" | "disabled";
  created_at: string;
  updated_at: string;
}

// --- Client Portal -----------------------------------------------------------
//
// See migration 0024_client_portal.sql for the schema. These rows model the
// shared workspace between a freelancer and their client(s).

export type PortalStatus = "active" | "archived" | "deleted";
export type PortalRole = "owner" | "client";

export interface PortalRow {
  id: string;
  owner_user_id: string;
  name: string;
  client_id: string | null;
  organization_id: string | null;
  brand_color: string | null;
  status: PortalStatus;
  welcome_video_url: string | null;
  welcome_message: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface PortalMemberRow {
  portal_id: string;
  user_id: string;
  role: PortalRole;
  invited_at: string;
  joined_at: string | null;
  revoked_at: string | null;
  last_read_at: string | null;
  last_seen_at: string | null;
  calendar_feed_token: string | null;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
}

export type PortalDocumentType = "contract" | "invoice" | "welcome" | "proposal";

export interface PortalDocumentCommentRow {
  id: string;
  portal_id: string;
  doc_type: PortalDocumentType;
  doc_id: string;
  author_id: string;
  body: string;
  resolved_at: string | null;
  created_at: string;
}

export interface PortalInvitationRow {
  id: string;
  portal_id: string;
  email: string;
  token_hash: string;
  invited_by: string;
  expires_at: string;
  accepted_at: string | null;
  accepted_by: string | null;
  created_at: string;
}

export interface PortalFileRow {
  id: string;
  portal_id: string;
  uploaded_by: string;
  r2_key: string;
  name: string;
  size_bytes: number;
  mime_type: string;
  category: "contract" | "deliverable" | "asset" | "invoice" | "meeting_note" | "misc";
  approval_status: "none" | "submitted" | "under_review" | "approved" | "revision_requested";
  current_version: number;
  previous_r2_key: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface PortalFileVersionRow {
  id: string;
  file_id: string;
  version_number: number;
  r2_key: string;
  name: string;
  size_bytes: number;
  mime_type: string;
  uploaded_by: string;
  changelog: string | null;
  created_at: string;
}

export type PortalUpdateType =
  | "progress" | "deliverable" | "revision"
  | "payment" | "milestone" | "meeting" | "general";

export type PortalUpdateApprovalStatus =
  | "none" | "submitted" | "under_review" | "approved" | "revision_requested";

export type PortalFileCategory =
  | "contract" | "deliverable" | "asset" | "invoice" | "meeting_note" | "misc";

export interface PortalUpdateRow {
  id: string;
  portal_id: string;
  author_id: string;
  update_type: PortalUpdateType;
  title: string;
  body: string | null;
  approval_status: PortalUpdateApprovalStatus;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type PortalUpdateReactionKind =
  | "acknowledged" | "comment" | "approved" | "revision_requested";

export interface PortalUpdateReactionRow {
  id: string;
  update_id: string;
  user_id: string;
  kind: PortalUpdateReactionKind;
  body: string | null;
  created_at: string;
}

export type PortalMeetingStatus =
  | "pending" | "accepted" | "declined" | "completed" | "cancelled";

export interface PortalMeetingRow {
  id: string;
  portal_id: string;
  requested_by: string;
  topic: string;
  proposed_time: string | null;
  meet_link: string | null;
  /** Google Calendar event id, so the event can be removed later. */
  google_event_id: string | null;
  notes: string | null;
  status: PortalMeetingStatus;
  scheduled_at: string | null;
  duration_minutes: number;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface PortalMessageRow {
  id: string;
  portal_id: string;
  parent_id: string | null;
  author_id: string;
  body: string;
  attachments: Json | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
}

export interface PortalReviewRow {
  id: string;
  portal_id: string;
  project_id: string;
  author_id: string;
  rating: number;
  title: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface PortalActivityRow {
  id: number;
  portal_id: string;
  actor_id: string | null;
  type: string;
  payload: Json;
  created_at: string;
}

export interface PortalStorageUsageRow {
  portal_id: string;
  total_bytes: number;
  file_count: number;
  updated_at: string;
}

export interface PortalNotificationOutboxRow {
  id: number;
  recipient_id: string;
  portal_id: string | null;
  event_type: string;
  payload: Json;
  scheduled_for: string;
  sent_at: string | null;
  created_at: string;
}

export interface PortalContractRow {
  portal_id: string;
  contract_id: string;
  added_at: string;
  added_by: string;
}

export interface PortalInvoiceRow {
  portal_id: string;
  invoice_id: string;
  added_at: string;
  added_by: string;
}

export interface PortalProposalRow {
  portal_id: string;
  proposal_id: string;
  added_at: string;
  added_by: string;
}

// --- welcome documents -----------------------------------------------------

export type WelcomeDocumentStatus = "draft" | "published" | "archived";

export interface WelcomeDocumentRow {
  id: string;
  user_id: string;
  client_id: string | null;
  project_id: string | null;
  title: string;
  intro: string | null;
  /** JSON-string array of `{ heading, body }` (same shape as contracts.content). */
  content: string;
  brand_color: string | null;
  cover_image_r2_key: string | null;
  status: WelcomeDocumentStatus;
  public_token: string | null;
  version: number;
  parent_id: string | null;
  acknowledgement_required: boolean;
  viewed_at: string | null;
  published_at: string | null;
  sent_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WelcomeDocumentViewRow {
  id: string;
  document_id: string;
  viewer_user_id: string | null;
  viewer_email: string | null;
  fingerprint_hash: string;
  user_agent: string | null;
  first_viewed_at: string;
  last_viewed_at: string;
  view_count: number;
}

export interface WelcomeDocumentAcknowledgementRow {
  id: string;
  document_id: string;
  viewer_user_id: string | null;
  viewer_name: string;
  viewer_email: string | null;
  ip_hash: string | null;
  user_agent: string | null;
  acknowledged_at: string;
}

export interface WelcomeDocumentTemplateRow {
  id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  intro: string | null;
  content: string;
  category: string | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export interface PortalWelcomeDocumentRow {
  portal_id: string;
  document_id: string;
  added_by: string | null;
  added_at: string;
}

export interface PortalProjectRow {
  portal_id: string;
  project_id: string;
  added_at: string;
  added_by: string;
  review_invited_at: string | null;
}

// --- Referral system (0035) -------------------------------------------------

export type ReferralStatus = "pending" | "completed" | "cancelled";

export interface ReferralEventRow {
  id: string;
  referrer_id: string;
  referred_id: string;
  status: ReferralStatus;
  reward_months: number;
  created_at: string;
  completed_at: string | null;
}

// --- Organizations / Teams (0098) --------------------------------------------

export interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  owner_user_id: string;
  brand_color: string | null;
  brand_tagline: string | null;
  logo_url: string | null;
  settings: Json;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface OrganizationMemberRow {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgRole;
  cost_rate: number;
  invited_by: string | null;
  invited_at: string;
  joined_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationInvitationRow {
  id: string;
  organization_id: string;
  email: string;
  role: OrgRole;
  token_hash: string;
  invited_by: string;
  expires_at: string;
  accepted_at: string | null;
  accepted_by: string | null;
  created_at: string;
}

export interface ProjectMemberRow {
  id: string;
  project_id: string;
  user_id: string;
  role: ProjectMemberRole;
  invited_by: string | null;
  invited_at: string;
  joined_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectCostRow {
  id: string;
  project_id: string;
  user_id: string;
  description: string | null;
  amount: number;
  currency: string;
  cost_date: string;
  category: string | null;
  created_at: string;
  updated_at: string;
}

export interface CollectionCaseRow {
  invoice_id: string;
  organization_id: string;
  revision: number;
  created_at: string;
}

export interface CollectionCaseEventRow {
  invoice_id: string;
  revision: number;
  id: string;
  actor_id: string | null;
  occurred_on: string;
  evidence_ref: string;
  kind: string;
  blocker: string | null;
  action: string | null;
  promise_amount: number | null;
  promise_date: string | null;
  promise_cash_baseline: number | null;
  created_at: string;
}

export interface CollectionReviewReceiptRow {
  id: string;
  invoice_id: string;
  organization_id: string;
  case_revision: number;
  item_key: string;
  review_day: string;
  actor_id: string | null;
  disposition: "accepted_for_manual_review" | "declined";
  kind: "internal_review" | "proposed_communication";
  action: string;
  recorded_at: string;
}

export interface CollectionPilotBaselineRow {
  invoice_id: string;
  organization_id: string;
  enrolled_at: string;
  enrolled_by: string | null;
  currency: string;
  total_amount: number;
  credited_amount: number;
  tds_applicable: boolean;
  tds_expected_amount: number;
  cash_received: number;
  tds_recorded: number;
  prior_payment_ids: string[];
}

export interface CollectionPilotCohortRow {
  id: string;
  organization_id: string;
  invoice_id: string | null;
  enrolled_at: string;
  currency: string;
  initial_cash: number;
}

// --- `Database` shape matching what `createClient<Database>()` expects ------

export interface Database {
  public: {
    Tables: {
      user_profiles: {
        Row: UserProfileRow;
        Insert: Partial<UserProfileRow> & Pick<UserProfileRow, "id" | "full_name" | "email">;
        Update: Partial<UserProfileRow>;
        Relationships: [];
      };
      clients: {
        Row: ClientRow;
        Insert: Partial<ClientRow> &
          Pick<ClientRow, "user_id" | "full_name">;
        Update: Partial<ClientRow>;
      };
      projects: {
        Row: ProjectRow;
        Insert: Partial<ProjectRow> &
          Pick<ProjectRow, "user_id" | "name">;
        Update: Partial<ProjectRow>;
        Relationships: [];
      };
      lead_forms: {
        Row: LeadFormRow;
        Insert: Partial<LeadFormRow> &
          Pick<LeadFormRow, "user_id" | "name" | "slug" | "title">;
        Update: Partial<LeadFormRow>;
      };
      lead_submissions: {
        Row: LeadSubmissionRow;
        Insert: Partial<LeadSubmissionRow> &
          Pick<
            LeadSubmissionRow,
            "form_id" | "user_id" | "name" | "email" | "project_summary" | "ivo_prompt"
          >;
        Update: Partial<LeadSubmissionRow>;
      };
      document_templates: {
        Row: DocumentTemplateRow;
        Insert: Partial<DocumentTemplateRow> &
          Pick<DocumentTemplateRow, "user_id" | "template_type" | "title">;
        Update: Partial<DocumentTemplateRow>;
      };
      invoices: {
        Row: InvoiceRow;
        Insert: Partial<InvoiceRow> &
          Pick<
            InvoiceRow,
            | "user_id"
            | "invoice_number"
            | "issue_date"
            | "due_date"
            | "subtotal"
            | "gst_amount"
            | "total_amount"
          >;
        Update: Partial<InvoiceRow>;
        Relationships: [];
      };
      invoice_items: {
        Row: InvoiceItemRow;
        Insert: Partial<InvoiceItemRow> &
          Pick<
            InvoiceItemRow,
            "invoice_id" | "description" | "quantity" | "unit_price" | "amount"
          >;
        Update: Partial<InvoiceItemRow>;
      };
      payment_milestones: {
        Row: PaymentMilestoneRow;
        Insert: Partial<PaymentMilestoneRow> & Pick<PaymentMilestoneRow, "user_id" | "proposal_id" | "position" | "label">;
        Update: Partial<PaymentMilestoneRow>;
        Relationships: [];
      };
      product_shortcuts: {
        Row: { organization_id: string; actor_id: string; product_ids: string[] | null; revision: number };
        Insert: { organization_id: string; actor_id: string; product_ids: string[] | null };
        Update: { product_ids: string[] | null; revision: number };
        Relationships: [];
      };
      collection_cases: {
        Row: CollectionCaseRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      collection_case_events: {
        Row: CollectionCaseEventRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      collection_review_receipts: {
        Row: CollectionReviewReceiptRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      collection_pilot_baselines: {
        Row: CollectionPilotBaselineRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      collection_pilot_cohort: {
        Row: CollectionPilotCohortRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      payment_claims: {
        Row: PaymentClaimRow;
        Insert: Partial<PaymentClaimRow> & Pick<PaymentClaimRow, "invoice_id" | "user_id" | "amount" | "paid_on">;
        Update: Partial<PaymentClaimRow>;
        Relationships: [];
      };
      barter_deals: {
        Row: BarterDealRow;
        Insert: Partial<BarterDealRow> &
          Pick<BarterDealRow, "user_id" | "brand_name" | "received_on" | "description" | "fair_value">;
        Update: Partial<BarterDealRow>;
        Relationships: [];
      };
      credit_notes: {
        Row: CreditNoteRow;
        Insert: Partial<CreditNoteRow> &
          Pick<CreditNoteRow, "user_id" | "invoice_id" | "credit_note_number" | "financial_year" | "reason" | "total_amount">;
        Update: Partial<CreditNoteRow>;
        Relationships: [];
      };
      invoice_payments: {
        Row: InvoicePaymentRow;
        Insert: Partial<InvoicePaymentRow> &
          Pick<InvoicePaymentRow, "invoice_id" | "user_id" | "amount" | "received_amount">;
        Update: Partial<InvoicePaymentRow>;
        Relationships: [];
      };
      automation_recipes: {
        Row: AutomationRecipeRow;
        Insert: Partial<AutomationRecipeRow> &
          Pick<AutomationRecipeRow, "user_id" | "trigger_key" | "name" | "description">;
        Update: Partial<AutomationRecipeRow>;
        Relationships: [];
      };
      automation_suggestions: {
        Row: AutomationSuggestionRow;
        Insert: Partial<AutomationSuggestionRow> &
          Pick<AutomationSuggestionRow, "user_id" | "trigger_key" | "title" | "prompt">;
        Update: Partial<AutomationSuggestionRow>;
        Relationships: [];
      };
      automation_runs: {
        Row: AutomationRunRow;
        Insert: Partial<AutomationRunRow> &
          Pick<AutomationRunRow, "user_id" | "trigger_key" | "status">;
        Update: Partial<AutomationRunRow>;
        Relationships: [];
      };
      ivo_conversations: {
        Row: IvoConversationRow;
        Insert: Partial<IvoConversationRow> & Pick<IvoConversationRow, "user_id">;
        Update: Partial<IvoConversationRow>;
        Relationships: [];
      };
      ivo_memories: {
        Row: IvoMemoryRow;
        Insert: Partial<IvoMemoryRow> & Pick<IvoMemoryRow, "user_id" | "content">;
        Update: Partial<IvoMemoryRow>;
        Relationships: [];
      };
      ivo_prepared_actions: {
        Row: IvoPreparedActionRow;
        Insert: Partial<IvoPreparedActionRow> &
          Pick<IvoPreparedActionRow, "user_id" | "kind" | "dedupe_key" | "title" | "body">;
        Update: Partial<IvoPreparedActionRow>;
        Relationships: [];
      };
      ivo_messages: {
        Row: IvoMessageRow;
        Insert: Partial<IvoMessageRow> &
          Pick<IvoMessageRow, "conversation_id" | "user_id" | "role">;
        Update: Partial<IvoMessageRow>;
        Relationships: [];
      };
      ivo_runs: {
        Row: IvoRunRow;
        Insert: Partial<IvoRunRow> & Pick<IvoRunRow, "user_id" | "operation">;
        Update: Partial<IvoRunRow>;
        Relationships: [];
      };
      ivo_action_attempts: {
        Row: IvoActionAttemptRow;
        Insert: Partial<IvoActionAttemptRow> &
          Pick<IvoActionAttemptRow, "user_id" | "tool_key" | "idempotency_key">;
        Update: Partial<IvoActionAttemptRow>;
        Relationships: [];
      };
      contracts: {
        Row: ContractRow;
        Insert: Partial<ContractRow> &
          Pick<ContractRow, "user_id" | "title">;
        Update: Partial<ContractRow>;
      };
      contract_signatures: {
        Row: ContractSignatureRow;
        Insert: Partial<ContractSignatureRow> &
          Pick<
            ContractSignatureRow,
            "contract_id" | "user_id" | "signature_type" | "legal_name"
          >;
        Update: Partial<ContractSignatureRow>;
      };
      proposals: {
        Row: ProposalRow;
        Insert: Partial<ProposalRow> &
          Pick<ProposalRow, "user_id" | "title">;
        Update: Partial<ProposalRow>;
        Relationships: [];
      };
      meetings: {
        Row: MeetingRow;
        Insert: Partial<MeetingRow> &
          Pick<MeetingRow, "user_id" | "topic" | "public_token">;
        Update: Partial<MeetingRow>;
        Relationships: [];
      };
      calendar_connections: {
        Row: CalendarConnectionRow;
        Insert: Partial<CalendarConnectionRow> &
          Pick<CalendarConnectionRow, "user_id">;
        Update: Partial<CalendarConnectionRow>;
        Relationships: [];
      };
      scheduling_settings: {
        Row: SchedulingSettingsRow;
        Insert: Partial<SchedulingSettingsRow> &
          Pick<SchedulingSettingsRow, "user_id">;
        Update: Partial<SchedulingSettingsRow>;
        Relationships: [];
      };
      questionnaires: {
        Row: QuestionnaireRow;
        Insert: Partial<QuestionnaireRow> &
          Pick<QuestionnaireRow, "user_id" | "title">;
        Update: Partial<QuestionnaireRow>;
        Relationships: [];
      };
      questionnaire_sends: {
        Row: QuestionnaireSendRow;
        Insert: Partial<QuestionnaireSendRow> &
          Pick<QuestionnaireSendRow, "user_id" | "title" | "public_token">;
        Update: Partial<QuestionnaireSendRow>;
        Relationships: [];
      };
      questionnaire_templates: {
        Row: QuestionnaireTemplateRow;
        Insert: Partial<QuestionnaireTemplateRow> &
          Pick<QuestionnaireTemplateRow, "user_id" | "title">;
        Update: Partial<QuestionnaireTemplateRow>;
        Relationships: [];
      };
      questionnaire_responses: {
        Row: QuestionnaireResponseRow;
        Insert: Partial<QuestionnaireResponseRow> &
          Pick<QuestionnaireResponseRow, "user_id" | "send_id" | "submission_key">;
        Update: Partial<QuestionnaireResponseRow>;
        Relationships: [];
      };
      questionnaire_sheet_integrations: {
        Row: QuestionnaireSheetIntegrationRow;
        Insert: Partial<QuestionnaireSheetIntegrationRow> &
          Pick<QuestionnaireSheetIntegrationRow, "user_id" | "questionnaire_id" | "spreadsheet_id" | "spreadsheet_url">;
        Update: Partial<QuestionnaireSheetIntegrationRow>;
        Relationships: [];
      };
      proposal_items: {
        Row: ProposalItemRow;
        Insert: Partial<ProposalItemRow> &
          Pick<ProposalItemRow, "proposal_id" | "description">;
        Update: Partial<ProposalItemRow>;
        Relationships: [];
      };
      files: {
        Row: FileRow;
        Insert: Partial<FileRow> &
          Pick<FileRow, "user_id" | "file_name" | "storage_path" | "file_size">;
        Update: Partial<FileRow>;
      };
      notifications: {
        Row: NotificationRow;
        Insert: Partial<NotificationRow> &
          Pick<NotificationRow, "user_id" | "type" | "title">;
        Update: Partial<NotificationRow>;
      };
      subscriptions: {
        Row: SubscriptionRow;
        Insert: Partial<SubscriptionRow> &
          Pick<SubscriptionRow, "user_id">;
        Update: Partial<SubscriptionRow>;
      };
      usage_counters: {
        Row: UsageCounterRow;
        Insert: Partial<UsageCounterRow> &
          Pick<UsageCounterRow, "user_id" | "metric" | "period_start" | "period_end">;
        Update: Partial<UsageCounterRow>;
      };
      time_entries: {
        Row: TimeEntryRow;
        Insert: Partial<TimeEntryRow> &
          Pick<TimeEntryRow, "user_id" | "started_at">;
        Update: Partial<TimeEntryRow>;
      };
      activity_events: {
        Row: ActivityEventRow;
        Insert: Partial<ActivityEventRow> &
          Pick<ActivityEventRow, "user_id" | "kind" | "entity_type" | "title">;
        Update: Partial<ActivityEventRow>;
      };
      invoice_payment_attempts: {
        Row: InvoicePaymentAttemptRow;
        Insert: Partial<InvoicePaymentAttemptRow> &
          Pick<
            InvoicePaymentAttemptRow,
            "invoice_id" | "user_id" | "amount" | "status"
          >;
        Update: Partial<InvoicePaymentAttemptRow>;
      };
      payment_connections: {
        Row: PaymentConnectionRow;
        Insert: Partial<PaymentConnectionRow> &
          Pick<PaymentConnectionRow, "user_id" | "provider" | "kind" | "value">;
        Update: Partial<PaymentConnectionRow>;
      };
      billing_payments: {
        Row: BillingPaymentRow;
        Insert: Partial<BillingPaymentRow> &
          Pick<
            BillingPaymentRow,
            "user_id" | "razorpay_payment_id" | "amount" | "status"
          >;
        Update: Partial<BillingPaymentRow>;
      };
      billing_coupons: {
        Row: BillingCouponRow;
        Insert: Partial<BillingCouponRow> &
          Pick<
            BillingCouponRow,
            "code" | "name" | "discount_type" | "discount_value"
          >;
        Update: Partial<BillingCouponRow>;
      };
      billing_coupon_redemptions: {
        Row: BillingCouponRedemptionRow;
        Insert: Partial<BillingCouponRedemptionRow> &
          Pick<
            BillingCouponRedemptionRow,
            | "coupon_id"
            | "user_id"
            | "plan"
            | "billing_cycle"
            | "subtotal_amount"
            | "discount_amount"
            | "final_amount"
          >;
        Update: Partial<BillingCouponRedemptionRow>;
      };
      invoice_receipts: {
        Row: InvoiceReceiptRow;
        Insert: Partial<InvoiceReceiptRow> &
          Pick<
            InvoiceReceiptRow,
            | "invoice_id"
            | "user_id"
            | "receipt_number"
            | "payment_method"
            | "amount"
            | "paid_at"
          >;
        Update: Partial<InvoiceReceiptRow>;
      };
      invoice_manual_confirmations: {
        Row: InvoiceManualConfirmationRow;
        Insert: Partial<InvoiceManualConfirmationRow> &
          Pick<
            InvoiceManualConfirmationRow,
            | "invoice_id"
            | "user_id"
            | "confirmed_by_user_id"
            | "amount"
            | "paid_at"
          >;
        Update: Partial<InvoiceManualConfirmationRow>;
      };
      billing_events: {
        Row: BillingEventRow;
        Insert: Partial<BillingEventRow> &
          Pick<BillingEventRow, "event_id" | "event_type" | "payload">;
        Update: Partial<BillingEventRow>;
      };
      delivery_logs: {
        Row: DeliveryLogRow;
        Insert: Partial<DeliveryLogRow> &
          Pick<DeliveryLogRow, "user_id" | "kind" | "entity_type">;
        Update: Partial<DeliveryLogRow>;
      };
      email_suppressions: {
        Row: EmailSuppressionRow;
        Insert: Partial<EmailSuppressionRow> &
          Pick<EmailSuppressionRow, "email" | "reason">;
        Update: Partial<EmailSuppressionRow>;
      };
      security_events: {
        Row: SecurityEventRow;
        Insert: Partial<SecurityEventRow> &
          Pick<SecurityEventRow, "kind">;
        Update: Partial<SecurityEventRow>;
      };
      admin_actions: {
        Row: AdminActionRow;
        Insert: Partial<AdminActionRow> &
          Pick<
            AdminActionRow,
            "actor_id" | "kind" | "target_type" | "success" | "duration_ms"
          >;
        Update: Partial<AdminActionRow>;
      };
      admin_notes: {
        Row: AdminNoteRow;
        Insert: Partial<AdminNoteRow> &
          Pick<AdminNoteRow, "actor_id" | "target_type" | "target_id" | "body">;
        Update: Partial<AdminNoteRow>;
      };
      platform_settings: {
        Row: PlatformSettingRow;
        Insert: Partial<PlatformSettingRow> &
          Pick<PlatformSettingRow, "key" | "value">;
        Update: Partial<PlatformSettingRow>;
      };
      portals: {
        Row: PortalRow;
        Insert: Partial<PortalRow> &
          Pick<PortalRow, "owner_user_id" | "name" | "organization_id">;
        Update: Partial<PortalRow>;
        Relationships: [];
      };
      portal_projects: {
        Row: PortalProjectRow;
        Insert: Partial<PortalProjectRow> &
          Pick<PortalProjectRow, "portal_id" | "project_id" | "added_by">;
        Update: Partial<PortalProjectRow>;
        Relationships: [];
      };
      portal_members: {
        Row: PortalMemberRow;
        Insert: Partial<PortalMemberRow> &
          Pick<PortalMemberRow, "portal_id" | "user_id" | "role">;
        Update: Partial<PortalMemberRow>;
      };
      portal_invitations: {
        Row: PortalInvitationRow;
        Insert: Partial<PortalInvitationRow> &
          Pick<
            PortalInvitationRow,
            "portal_id" | "email" | "token_hash" | "invited_by" | "expires_at"
          >;
        Update: Partial<PortalInvitationRow>;
      };
      portal_files: {
        Row: PortalFileRow;
        Insert: Partial<PortalFileRow> &
          Pick<
            PortalFileRow,
            | "portal_id"
            | "uploaded_by"
            | "r2_key"
            | "name"
            | "size_bytes"
            | "mime_type"
          >;
        Update: Partial<PortalFileRow>;
      };
      portal_messages: {
        Row: PortalMessageRow;
        Insert: Partial<PortalMessageRow> &
          Pick<PortalMessageRow, "portal_id" | "author_id" | "body">;
        Update: Partial<PortalMessageRow>;
      };
      portal_document_comments: {
        Row: PortalDocumentCommentRow;
        Insert: Partial<PortalDocumentCommentRow> &
          Pick<PortalDocumentCommentRow, "portal_id" | "doc_type" | "doc_id" | "author_id" | "body">;
        Update: Partial<PortalDocumentCommentRow>;
      };
      push_subscriptions: {
        Row: PushSubscriptionRow;
        Insert: Partial<PushSubscriptionRow> &
          Pick<PushSubscriptionRow, "user_id" | "endpoint" | "p256dh" | "auth">;
        Update: Partial<PushSubscriptionRow>;
      };
      portal_activity: {
        Row: PortalActivityRow;
        Insert: Partial<PortalActivityRow> &
          Pick<PortalActivityRow, "portal_id" | "type">;
        Update: Partial<PortalActivityRow>;
      };
      portal_storage_usage: {
        Row: PortalStorageUsageRow;
        Insert: Partial<PortalStorageUsageRow> &
          Pick<PortalStorageUsageRow, "portal_id">;
        Update: Partial<PortalStorageUsageRow>;
      };
      portal_notification_outbox: {
        Row: PortalNotificationOutboxRow;
        Insert: Partial<PortalNotificationOutboxRow> &
          Pick<
            PortalNotificationOutboxRow,
            "recipient_id" | "event_type" | "payload"
          >;
        Update: Partial<PortalNotificationOutboxRow>;
      };
      portal_updates: {
        Row: PortalUpdateRow;
        Insert: Partial<PortalUpdateRow> &
          Pick<PortalUpdateRow, "portal_id" | "author_id" | "title">;
        Update: Partial<PortalUpdateRow>;
      };
      portal_reviews: {
        Row: PortalReviewRow;
        Insert: Partial<PortalReviewRow> &
          Pick<PortalReviewRow, "portal_id" | "project_id" | "author_id" | "rating" | "title" | "body">;
        Update: Partial<PortalReviewRow>;
      };
      portal_update_reactions: {
        Row: PortalUpdateReactionRow;
        Insert: Partial<PortalUpdateReactionRow> &
          Pick<PortalUpdateReactionRow, "update_id" | "user_id" | "kind">;
        Update: Partial<PortalUpdateReactionRow>;
      };
      portal_meetings: {
        Row: PortalMeetingRow;
        Insert: Partial<PortalMeetingRow> &
          Pick<PortalMeetingRow, "portal_id" | "requested_by" | "topic">;
        Update: Partial<PortalMeetingRow>;
      };
      portal_contracts: {
        Row: PortalContractRow;
        Insert: Partial<PortalContractRow> &
          Pick<PortalContractRow, "portal_id" | "contract_id" | "added_by">;
        Update: Partial<PortalContractRow>;
      };
      portal_invoices: {
        Row: PortalInvoiceRow;
        Insert: Partial<PortalInvoiceRow> &
          Pick<PortalInvoiceRow, "portal_id" | "invoice_id" | "added_by">;
        Update: Partial<PortalInvoiceRow>;
      };
      portal_proposals: {
        Row: PortalProposalRow;
        Insert: Partial<PortalProposalRow> &
          Pick<PortalProposalRow, "portal_id" | "proposal_id" | "added_by">;
        Update: Partial<PortalProposalRow>;
      };
      welcome_documents: {
        Row: WelcomeDocumentRow;
        Insert: Partial<WelcomeDocumentRow> &
          Pick<WelcomeDocumentRow, "user_id" | "title">;
        Update: Partial<WelcomeDocumentRow>;
      };
      welcome_document_views: {
        Row: WelcomeDocumentViewRow;
        Insert: Partial<WelcomeDocumentViewRow> &
          Pick<WelcomeDocumentViewRow, "document_id" | "fingerprint_hash">;
        Update: Partial<WelcomeDocumentViewRow>;
      };
      welcome_document_acknowledgements: {
        Row: WelcomeDocumentAcknowledgementRow;
        Insert: Partial<WelcomeDocumentAcknowledgementRow> &
          Pick<WelcomeDocumentAcknowledgementRow, "document_id" | "viewer_name">;
        Update: Partial<WelcomeDocumentAcknowledgementRow>;
      };
      welcome_document_templates: {
        Row: WelcomeDocumentTemplateRow;
        Insert: Partial<WelcomeDocumentTemplateRow> &
          Pick<WelcomeDocumentTemplateRow, "title" | "content">;
        Update: Partial<WelcomeDocumentTemplateRow>;
      };
portal_welcome_documents: {
    Row: PortalWelcomeDocumentRow;
    Insert: Partial<PortalWelcomeDocumentRow> &
      Pick<PortalWelcomeDocumentRow, "portal_id" | "document_id">;
    Update: Partial<PortalWelcomeDocumentRow>;
  };
  referral_events: {
    Row: ReferralEventRow;
    Insert: Partial<ReferralEventRow> &
      Pick<ReferralEventRow, "referrer_id" | "referred_id">;
    Update: Partial<ReferralEventRow>;
  };
recurring_invoices: {
    Row: RecurringInvoiceRow;
    Insert: Partial<RecurringInvoiceRow> &
      Pick<RecurringInvoiceRow, "user_id" | "client_id" | "frequency" | "start_date" | "items">;
    Update: Partial<RecurringInvoiceRow>;
    Relationships: [];
  };
  organizations: {
    Row: OrganizationRow;
    Insert: Partial<OrganizationRow> &
      Pick<OrganizationRow, "name" | "slug" | "owner_user_id">;
    Update: Partial<OrganizationRow>;
    Relationships: [];
  };
  organization_members: {
    Row: OrganizationMemberRow;
    Insert: Partial<OrganizationMemberRow> &
      Pick<OrganizationMemberRow, "organization_id" | "user_id" | "role">;
    Update: Partial<OrganizationMemberRow>;
    Relationships: [];
  };
  organization_invitations: {
    Row: OrganizationInvitationRow;
    Insert: Partial<OrganizationInvitationRow> &
      Pick<OrganizationInvitationRow, "organization_id" | "email" | "role" | "token_hash" | "invited_by" | "expires_at">;
    Update: Partial<OrganizationInvitationRow>;
    Relationships: [];
  };
  project_members: {
    Row: ProjectMemberRow;
    Insert: Partial<ProjectMemberRow> &
      Pick<ProjectMemberRow, "project_id" | "user_id" | "role">;
    Update: Partial<ProjectMemberRow>;
    Relationships: [];
  };
  project_costs: {
    Row: ProjectCostRow;
    Insert: Partial<ProjectCostRow> &
      Pick<ProjectCostRow, "project_id" | "user_id" | "amount" | "currency">;
    Update: Partial<ProjectCostRow>;
    Relationships: [];
  };
  api_keys: {
    Row: ApiKeyRow;
    Insert: Partial<ApiKeyRow> &
      Pick<ApiKeyRow, "organization_id" | "name" | "key_prefix" | "key_hash" | "created_by">;
    Update: Partial<ApiKeyRow>;
    Relationships: [];
  };
  webhooks: {
    Row: WebhookRow;
    Insert: Partial<WebhookRow> &
      Pick<WebhookRow, "organization_id" | "url" | "secret" | "secret_prefix" | "created_by">;
    Update: Partial<WebhookRow>;
    Relationships: [];
  };
};
Views: {
      admin_user_overview: {
        Row: AdminUserOverviewRow;
      };
    };
Functions: {
    enroll_collection_pilot: {
      Args: { p_invoice_id: string; p_event_id: string };
      Returns: number;
    };
    record_collection_review: {
      Args: { p_organization_id: string; p_invoice_id: string; p_actor_id: string; p_case_revision: number; p_item_key: string; p_review_day: string; p_disposition: string; p_kind: string; p_action: string };
      Returns: string;
    };
    append_collection_case_event: {
      Args: { p_invoice_id: string; p_event_id: string; p_expected_revision: number; p_kind: string; p_evidence_ref: string; p_blocker?: string; p_action?: string; p_promise_amount?: number; p_promise_date?: string };
      Returns: number;
    };
    increment_usage: {
      Args: {
        p_user_id: string;
        p_metric: string;
        p_delta?: number;
        p_now?: string;
      };
      Returns: number;
    };
    increment_coupon_redemption: {
      Args: {
        p_coupon_id: string;
      };
      Returns: void;
    };
    compute_next_recurring_date: {
      Args: {
        p_frequency: string;
        p_interval: number;
        p_day_of_month: number | null;
        p_day_of_week: number | null;
        p_start_date: string;
        p_after_date: string;
      };
      Returns: string;
    };
    is_org_member: {
      Args: {
        p_org_id: string;
        p_user_id: string;
      };
      Returns: boolean;
    };
    has_org_role: {
      Args: {
        p_org_id: string;
        p_user_id: string;
        p_roles: OrgRole[];
      };
      Returns: boolean;
    };
    is_project_member: {
      Args: {
        p_project_id: string;
        p_user_id: string;
      };
      Returns: boolean;
    };
    /** 0115: the user's workspace, created if they have none. Service role only. */
    ensure_personal_organization: {
      Args: { p_user_id: string };
      Returns: string | null;
    };
    /** 0102: validated active org for the signed-in user. */
    my_active_org: {
      Args: { p_requested?: string | null };
      Returns: string | null;
    };
    /** 0102: the active org owner's subscription row (plan gates). */
    workspace_subscription: {
      Args: Record<string, never>;
      Returns: SubscriptionRow[];
    };
    /** 0102: numbering settings for an org (defaults to the active org). */
    org_invoice_numbering: {
      Args: { p_org?: string | null };
      Returns: Array<{ prefix: string; next_number: number; padding: number }>;
    };
    /** 0102: monotonic counter advance; returns the new next number. */
    advance_org_invoice_counter: {
      Args: { p_used: number; p_org?: string | null };
      Returns: number;
    };
    /** 0106: next credit note number for a financial year, e.g. CN/2026-27/0001. */
    next_credit_note_number: {
      Args: { p_fy: string; p_org?: string | null };
      Returns: string;
    };
    /** 0102: service role only. */
    revoke_user_sessions: {
      Args: { p_user_ids: string[] };
      Returns: number;
    };
  };
  Enums: Record<string, never>;
  CompositeTypes: Record<string, never>;
};
}

type TypedTables<Tables> = {
  [Name in keyof Tables]: Tables[Name] extends {
    Row: infer Row;
    Insert: infer Insert;
    Update: infer Update;
  }
    ? Omit<Tables[Name], "Row" | "Insert" | "Update" | "Relationships"> & {
        Row: Row & Record<string, unknown>;
        Insert: Insert & Record<string, unknown>;
        Update: Update & Record<string, unknown>;
        Relationships: [];
      }
    : Tables[Name] extends { Row: infer Row }
      ? Omit<Tables[Name], "Row" | "Relationships"> & {
          Row: Row & Record<string, unknown>;
          Relationships: [];
        }
      : never;
};

type TypedFunctions<Functions> = {
  [Name in keyof Functions]: Functions[Name] extends {
    Args: infer Args;
    Returns: infer Returns;
  }
    ? Omit<Functions[Name], "Args" | "Returns"> & {
        Args: Args & Record<string, unknown>;
        Returns: Returns;
      }
    : never;
};

export type OrganizationDatabase = {
  public: {
    Tables: TypedTables<
      Pick<
        Database["public"]["Tables"],
        | "organization_members"
        | "organizations"
        | "organization_invitations"
        | "projects"
        | "project_members"
        | "invoices"
        | "product_shortcuts"
        | "collection_cases"
        | "collection_case_events"
        | "collection_review_receipts"
        | "collection_pilot_baselines"
        | "collection_pilot_cohort"
        | "invoice_payments"
        | "clients"
        | "payment_claims"
        | "project_costs"
        | "user_profiles"
        | "portals"
        | "portal_projects"
        | "subscriptions"
        | "activity_events"
        | "api_keys"
        | "webhooks"
      >
    >;
    Views: Record<string, never>;
    Functions: TypedFunctions<
      Pick<
        Database["public"]["Functions"],
        | "is_org_member"
        | "has_org_role"
        | "is_project_member"
        | "my_active_org"
        | "ensure_personal_organization"
        | "workspace_subscription"
        | "org_invoice_numbering"
        | "advance_org_invoice_counter"
        | "next_credit_note_number"
        | "revoke_user_sessions"
        | "append_collection_case_event"
        | "record_collection_review"
        | "enroll_collection_pilot"
      >
    >;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
