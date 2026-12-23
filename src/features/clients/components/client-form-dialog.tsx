"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { StateSelect } from "@/features/onboarding/components/state-select";
import { useProfile } from "@/features/profile/context";
import { isValidStateCode } from "@/features/gst/state-codes";

import type { ClientRecord } from "../server";
import { createClientAction, updateClientAction, type ActionResult } from "../actions";

const COUNTRIES: { code: string; name: string; currency: string; locale: string; phoneCode: string }[] =
  [
    { code: "IN", name: "India", currency: "INR", locale: "en-IN", phoneCode: "+91" },
    { code: "US", name: "United States", currency: "USD", locale: "en-US", phoneCode: "+1" },
    { code: "GB", name: "United Kingdom", currency: "GBP", locale: "en-GB", phoneCode: "+44" },
    { code: "AE", name: "United Arab Emirates", currency: "AED", locale: "en-AE", phoneCode: "+971" },
    { code: "AU", name: "Australia", currency: "AUD", locale: "en-AU", phoneCode: "+61" },
    { code: "CA", name: "Canada", currency: "CAD", locale: "en-CA", phoneCode: "+1" },
    { code: "SG", name: "Singapore", currency: "SGD", locale: "en-SG", phoneCode: "+65" },
    { code: "DE", name: "Germany", currency: "EUR", locale: "de-DE", phoneCode: "+49" },
    { code: "FR", name: "France", currency: "EUR", locale: "fr-FR", phoneCode: "+33" },
    { code: "NL", name: "Netherlands", currency: "EUR", locale: "nl-NL", phoneCode: "+31" },
    { code: "ES", name: "Spain", currency: "EUR", locale: "es-ES", phoneCode: "+34" },
    { code: "IE", name: "Ireland", currency: "EUR", locale: "en-IE", phoneCode: "+353" },
    { code: "CH", name: "Switzerland", currency: "CHF", locale: "de-CH", phoneCode: "+41" },
    { code: "JP", name: "Japan", currency: "JPY", locale: "ja-JP", phoneCode: "+81" },
    { code: "NZ", name: "New Zealand", currency: "NZD", locale: "en-NZ", phoneCode: "+64" },
    { code: "ZA", name: "South Africa", currency: "ZAR", locale: "en-ZA", phoneCode: "+27" },
    { code: "SA", name: "Saudi Arabia", currency: "SAR", locale: "ar-SA", phoneCode: "+966" },
    { code: "ZZ", name: "Other (international)", currency: "USD", locale: "en-US", phoneCode: "" },
  ];

const CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "AUD",
  "CAD",
  "SGD",
  "AED",
  "CHF",
  "JPY",
  "NZD",
  "ZAR",
  "SAR",
  "INR",
];

function localeForCountry(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.locale ?? "en-US";
}
function currencyForCountry(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.currency ?? "USD";
}
function phoneCodeForCountry(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.phoneCode ?? "";
}
function normalizePhoneForCountry(
  rawPhone: FormDataEntryValue | null,
  countryCode: string,
): string | null {
  const phone = String(rawPhone ?? "").trim();
  if (!phone) return null;
  if (phone.startsWith("+")) return phone;
  const dialCode = phoneCodeForCountry(countryCode);
  return dialCode ? `${dialCode} ${phone}` : phone;
}
function phoneInputValueForCountry(rawPhone: string | null | undefined, countryCode: string): string {
  const phone = rawPhone?.trim() ?? "";
  const dialCode = phoneCodeForCountry(countryCode);
  if (!phone || !dialCode) return phone;
  return phone.startsWith(dialCode) ? phone.slice(dialCode.length).trim() : phone;
}
function stateCodeFromGstin(gstin: string): string | null {
  const code = gstin.trim().slice(0, 2);
  return isValidStateCode(code) ? code : null;
}

// Both `createClientAction` + `updateClientAction` resolve to this shape;
// the client-side form only reads `ok` / `error` / `fieldErrors`.
type ClientFormResult = ActionResult<{ id: string }>;

interface ClientFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided, the dialog is in "edit" mode and pre-fills the form. */
  client?: ClientRecord;
  onSaved?: (client: {
    id: string;
    fullName: string;
    businessName: string | null;
    email: string | null;
  }) => void;
}

/**
 * Add / edit client dialog. Submits via the GST-aware
 * `createClientAction` / `updateClientAction` server actions and refreshes
 * the surrounding route on success so the new row shows up immediately.
 */
export function ClientFormDialog({ open, onOpenChange, client, onSaved }: ClientFormDialogProps) {
  const router = useRouter();
  const { profile } = useProfile();
  const isEdit = !!client;
  const formId = React.useId();
  const [pending, startTransition] = React.useTransition();
  const [state, setState] = React.useState<ClientFormResult | undefined>();
  const [gstRegistered, setGstRegistered] = React.useState<boolean>(client?.gstRegistered ?? false);
  const [country, setCountry] = React.useState<string>(client?.country ?? "IN");
  const [currency, setCurrency] = React.useState<string>(client?.currency ?? "INR");
  const [gstin, setGstin] = React.useState<string>(client?.gstin ?? "");
  const [selectedStateCode, setSelectedStateCode] = React.useState<string>(client?.stateCode ?? "");
  const [tdsApplicable, setTdsApplicable] = React.useState<boolean>(client?.tdsApplicable ?? false);
  const [tdsKind, setTdsKind] = React.useState<"professional" | "technical">(
    client?.tdsKind ?? "professional",
  );
  const [remindersPaused, setRemindersPaused] = React.useState<boolean>(
    client?.remindersPaused ?? false,
  );

  // Reset transient state when the dialog re-opens or switches client.
  React.useEffect(() => {
    if (open) {
      setState(undefined);
      setGstRegistered(client?.gstRegistered ?? false);
      setCountry(client?.country ?? "IN");
      setCurrency(client?.currency ?? "INR");
      setGstin(client?.gstin ?? "");
      setSelectedStateCode(client?.stateCode ?? "");
      setTdsApplicable(client?.tdsApplicable ?? false);
      setTdsKind(client?.tdsKind ?? "professional");
      setRemindersPaused(client?.remindersPaused ?? false);
    }
  }, [open, client]);

  const errs = state && !state.ok ? state.fieldErrors : undefined;
  // Editing a GST client before business setup must preserve their registration.
  const canEditGst = Boolean(profile?.gstRegistered || client?.gstRegistered);
  const isDomestic = country === "IN";
  // Only GST-registered clients must have an address up front (Rule 46).
  const addressRequired = isDomestic && canEditGst && gstRegistered;
  const selectedPhoneCode = phoneCodeForCountry(country);
  const phoneDefaultValue = phoneInputValueForCountry(client?.phone, country);

  const handleSubmit = (formData: FormData) => {
    const draftClient = {
      fullName: String(formData.get("fullName") ?? "").trim(),
      businessName: String(formData.get("businessName") ?? "").trim() || null,
      email: String(formData.get("email") ?? "").trim() || null,
    };
    // Foreign clients are never GST-registered; GST only applies to India.
    const isDomestic = country === "IN";
    const finalGstRegistered = isDomestic && canEditGst && gstRegistered;
    formData.set("country", country);
    formData.set("currency", isDomestic ? "INR" : currency);
    formData.set("locale", localeForCountry(country));
    const normalizedPhone = normalizePhoneForCountry(formData.get("phone"), country);
    if (normalizedPhone) formData.set("phone", normalizedPhone);
    formData.set("gstRegistered", finalGstRegistered ? "true" : "false");
    formData.set("tdsApplicable", isDomestic && tdsApplicable ? "true" : "false");
    formData.set("tdsKind", tdsKind);
    formData.set("remindersPaused", remindersPaused ? "true" : "false");
    if (isEdit) formData.set("id", client.id);
    startTransition(async () => {
      const res = isEdit
        ? await updateClientAction(undefined, formData)
        : await createClientAction(undefined, formData);
      setState(res);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (!isEdit && res.data?.id) {
        onSaved?.({
          id: res.data.id,
          fullName: draftClient.fullName,
          businessName: draftClient.businessName,
          email: draftClient.email,
        });
      }
      toast.success(res.message ?? (isEdit ? "Client updated" : "Client added"));
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      className="sm:max-w-2xl sm:max-h-[88vh] sm:overflow-y-auto"
      title={isEdit ? "Edit client" : "Add client"}
      description={
        isEdit
          ? "Update this client's contact and billing details."
          : "Save a name and location now. You can add contact and billing details later."
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!pending) handleSubmit(new FormData(event.currentTarget));
        }}
        onInvalidCapture={(event) => {
          const details = (event.target as HTMLElement).closest("details");
          if (details) details.open = true;
        }}
        className="space-y-4 [&_input]:min-h-11 [&_input]:rounded-sm [&_select]:rounded-sm"
      >
        {state && !state.ok && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          >
            {state.error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client name" required error={errs?.fullName?.[0]}>
            <Input
              name="fullName"
              defaultValue={client?.fullName ?? ""}
              required
              placeholder="Acme Corp."
            />
          </Field>
          <Field label="Email" error={errs?.email?.[0]}>
            <Input
              name="email"
              type="email"
              defaultValue={client?.email ?? ""}
              placeholder="contact@acme.com"
            />
          </Field>
          <Field label="Country / region" error={errs?.country?.[0]}>
            <select
              name="country"
              value={country}
              onChange={(e) => {
                const c = e.target.value;
                setCountry(c);
                setCurrency(c === "IN" ? "INR" : currencyForCountry(c));
                if (c !== "IN") setSelectedStateCode("");
              }}
              className="block h-11 w-full rounded-lg border bg-background px-3 text-sm"
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          {isDomestic && (
            <Field label="State" required error={errs?.stateCode?.[0]}>
              <StateSelect
                name="stateCode"
                value={selectedStateCode}
                onValueChange={setSelectedStateCode}
                required
              />
            </Field>
          )}

          {!isDomestic ? (
            <Field label="Invoice currency" error={errs?.currency?.[0]}>
              <select
                name="currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="block h-11 w-full rounded-lg border bg-background px-3 text-sm"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
        </div>

        <details className="group rounded-lg border px-4" open={isEdit || !!errs}>
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium">
            Contact, billing and reminders
            <span aria-hidden className="text-lg text-primary group-open:hidden">
              +
            </span>
            <span aria-hidden className="hidden text-lg text-primary group-open:block">
              −
            </span>
          </summary>
          <div className="space-y-4 pb-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Business name" error={errs?.businessName?.[0]}>
                <Input
                  name="businessName"
                  defaultValue={client?.businessName ?? ""}
                  placeholder="Legal entity, if different"
                />
              </Field>
              <Field label="Phone" error={errs?.phone?.[0]}>
                <div className="flex h-11 rounded-lg border border-input bg-background shadow-sm transition-all focus-within:border-primary/40 focus-within:ring-4 focus-within:ring-primary/15">
                  {selectedPhoneCode ? (
                    <span className="inline-flex min-w-14 items-center justify-center border-r px-3 text-sm font-medium text-muted-foreground">
                      {selectedPhoneCode}
                    </span>
                  ) : null}
                  <Input
                    name="phone"
                    type="tel"
                    defaultValue={phoneDefaultValue}
                    placeholder={selectedPhoneCode ? "Phone number" : "+ country code and number"}
                    className="h-full flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0"
                  />
                </div>
              </Field>
            </div>

            {isDomestic && canEditGst && (
              <div className="flex items-start justify-between rounded-lg border p-4">
                <div className="space-y-1">
                  <Label htmlFor="gstRegistered" className="text-sm font-medium">
                    GST registered?
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Enter their GSTIN and billing address.
                  </p>
                </div>
                <Switch id="gstRegistered" checked={gstRegistered} onCheckedChange={setGstRegistered} />
              </div>
            )}

            {isDomestic && canEditGst && gstRegistered && (
              <Field label="GSTIN" required error={errs?.gstin?.[0]}>
                <Input
                  name="gstin"
                  value={gstin}
                  onChange={(event) => {
                    const next = event.target.value.toUpperCase();
                    setGstin(next);
                    const nextStateCode = stateCodeFromGstin(next);
                    if (nextStateCode) setSelectedStateCode(nextStateCode);
                  }}
                  maxLength={15}
                  placeholder="22AAAAA0000A1Z5"
                  className="font-mono uppercase"
                  required
                />
              </Field>
            )}

            <Field
              label={addressRequired ? "Billing address" : "Billing address (optional)"}
              required={addressRequired}
              error={errs?.billingAddress?.[0]}
            >
              <Textarea
                name="billingAddress"
                rows={2}
                defaultValue={client?.billingAddress ?? ""}
                required={addressRequired}
                placeholder={
                  isDomestic
                    ? "Street, city, postal code"
                    : "Street, city, state/region, postal code, country"
                }
              />
            </Field>

            {isDomestic && (
              <div className="space-y-3 rounded-lg border p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <Label htmlFor="tdsApplicable" className="text-sm font-medium">
                      Client deducts TDS?
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Turn on if this client (usually a company or firm) deducts TDS before paying you.
                      Invoices will show the net amount to pay, and the TDS ledger will track their Form
                      16A certificates.
                    </p>
                  </div>
                  <Switch
                    id="tdsApplicable"
                    checked={tdsApplicable}
                    onCheckedChange={setTdsApplicable}
                  />
                </div>
                {tdsApplicable && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Type of work" error={errs?.tdsKind?.[0]}>
                      <select
                        name="tdsKindSelect"
                        value={tdsKind}
                        onChange={(e) =>
                          setTdsKind(e.target.value === "technical" ? "technical" : "professional")
                        }
                        className="block h-11 w-full rounded-lg border bg-background px-3 text-sm"
                      >
                        <option value="professional">Professional services (10%)</option>
                        <option value="technical">Technical services (2%)</option>
                      </select>
                    </Field>
                    <Field label="Rate they apply (optional)" error={errs?.tdsRateOverride?.[0]}>
                      <Input
                        name="tdsRateOverride"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={100}
                        step="0.01"
                        defaultValue={client?.tdsRateOverride ?? ""}
                        placeholder="Leave blank for the standard rate"
                      />
                    </Field>
                    <p className="text-xs text-muted-foreground sm:col-span-2">
                      Rates are estimates under the Income-tax Act. The client decides the final
                      deduction — confirm the category with them or your CA.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
              <div className="space-y-1">
                <Label htmlFor="remindersPaused" className="text-sm font-medium">
                  Pause payment reminders
                </Label>
                <p className="text-xs text-muted-foreground">
                  No automatic reminder emails to this client — e.g. while you sort out a dispute.
                </p>
              </div>
              <Switch
                id="remindersPaused"
                checked={remindersPaused}
                onCheckedChange={setRemindersPaused}
              />
            </div>

            <Field label="Notes" error={errs?.notes?.[0]}>
              <Textarea
                name="notes"
                rows={3}
                defaultValue={client?.notes ?? ""}
                placeholder="Payment terms, key contacts, anything worth remembering…"
              />
            </Field>
          </div>
        </details>
      </form>

      <div className="mt-2 flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end sm:space-x-2">
        <Button
          className="min-h-11"
          type="button"
          variant="ghost"
          onClick={() => onOpenChange(false)}
          disabled={pending}
        >
          Cancel
        </Button>
        <Button className="min-h-11" type="submit" form={formId} disabled={pending}>
          {pending ? "Saving…" : isEdit ? "Save changes" : "Add client"}
        </Button>
      </div>
    </ResponsiveModal>
  );
}

function Field({
  label,
  required,
  error,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block space-y-1.5 ${className ?? ""}`}>
      <span className="block text-sm font-medium">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </span>
      {children}
      {error && <span className="block text-xs text-destructive">{error}</span>}
    </label>
  );
}
