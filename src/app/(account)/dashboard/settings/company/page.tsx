"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  SettingsSection,
  SettingsField,
  SettingsPageHeader,
} from "@/features/settings/components/settings-section";
import { useProfile } from "@/features/profile/context";
import {
  updateBusinessAddress,
  updateBusinessDetails,
  updateTaxInfo,
  updateMsmeInfo,
  updatePersona,
} from "@/features/profile/actions";
import type {
  AddressInput,
  BusinessDetailsInput,
  TaxInfoInput,
  MsmeInfoInput,
} from "@/features/profile/schemas";
import { BUSINESS_TYPE_OPTIONS } from "@/features/onboarding/types";
import { StateSelect } from "@/features/onboarding/components/state-select";
import type { Persona } from "@/features/onboarding/types";
import { cn } from "@/lib/utils";

const PERSONA_OPTIONS: Array<{ value: Persona; title: string; hint: string }> = [
  { value: "freelancer", title: "Freelancer", hint: "Design, code, writing, consulting — on my own" },
  { value: "agency", title: "Agency or studio", hint: "A team doing client work together" },
  { value: "creator", title: "Creator", hint: "Brand deals, sponsorships, collabs" },
  { value: "services", title: "Other services", hint: "Tutor, coach, photographer, CA…" },
];

export default function CompanySettingsPage() {
  const { profile, setProfile } = useProfile();
  const [persona, setPersona] = React.useState<Persona | null>(profile?.persona ?? null);
  const [personaSaving, setPersonaSaving] = React.useState(false);

  async function savePersona() {
    if (!persona) return;
    setPersonaSaving(true);
    const res = await updatePersona(persona);
    setPersonaSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    if (res.data?.profile) setProfile(res.data.profile);
    toast.success(res.message ?? "Saved");
  }

  const businessForm = useForm<BusinessDetailsInput>({
    defaultValues: {
      businessName: profile?.businessName ?? "",
      legalName: profile?.legalName ?? "",
      businessType: profile?.businessType ?? "individual",
      businessEmail: profile?.businessEmail ?? "",
      businessPhone: profile?.businessPhone ?? "",
      website: profile?.website ?? "",
    },
  });

  const taxForm = useForm<TaxInfoInput>({
    defaultValues: {
      gstRegistered: profile?.gstRegistered ?? false,
      gstin: profile?.gstin ?? "",
      pan: profile?.pan ?? "",
      stateCode: profile?.stateCode ?? undefined,
      country: profile?.country ?? "IN",
    } as TaxInfoInput,
  });

  const msmeForm = useForm<MsmeInfoInput>({
    defaultValues: {
      udyamNumber: profile?.udyamNumber ?? "",
      udyamCategory: profile?.udyamCategory ?? undefined,
      msmeInterestInReminders: profile?.msmeInterestInReminders ?? false,
    },
  });

  const saveMsme = msmeForm.handleSubmit(async (values) => {
    const res = await updateMsmeInfo(values);
    if (!res.ok) {
      const fe = (res as { fieldErrors?: Record<string, string[] | undefined> }).fieldErrors;
      if (fe?.udyamNumber?.[0]) msmeForm.setError("udyamNumber", { message: fe.udyamNumber[0] });
      if (fe?.udyamCategory?.[0]) msmeForm.setError("udyamCategory", { message: fe.udyamCategory[0] });
      toast.error(res.error);
      return;
    }
    setProfile(res.data?.profile ?? null);
    msmeForm.reset(values);
    toast.success(res.message ?? "MSME details saved");
  });

  const addressForm = useForm<AddressInput>({
    defaultValues: {
      addressLine1: profile?.addressLine1 ?? "",
      addressLine2: profile?.addressLine2 ?? "",
      city: profile?.city ?? "",
      stateCode: profile?.stateCode ?? undefined,
      postalCode: profile?.postalCode ?? "",
      country: profile?.country ?? "IN",
    },
  });

  const saveBusiness = businessForm.handleSubmit(async (values) => {
    const res = await updateBusinessDetails(values);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setProfile(res.data?.profile ?? null);
    businessForm.reset(values);
    toast.success(res.message ?? "Business details saved");
  });

  const saveTax = taxForm.handleSubmit(async (values) => {
    const res = await updateTaxInfo(values);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setProfile(res.data?.profile ?? null);
    taxForm.reset(values);
    toast.success(res.message ?? "Tax info saved");
  });

  const saveAddress = addressForm.handleSubmit(async (values) => {
    const res = await updateBusinessAddress(values);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setProfile(res.data?.profile ?? null);
    addressForm.reset(values);
    toast.success(res.message ?? "Address saved");
  });

  const gstRegistered = taxForm.watch("gstRegistered");
  const businessErrors = businessForm.formState.errors;
  const taxErrors = taxForm.formState.errors;
  const addressErrors = addressForm.formState.errors;

  return (
    <>
      <SettingsPageHeader
        pose="ivo-paper"
        title="Your business details"
        description="Business details shown on your invoices, receipts, and contracts."
      />

      <SettingsSection
        title="Kind of work"
        description="Shapes your sidebar and setup steps. Nothing is deleted — hidden pages still open from search (⌘K)."
        onSave={savePersona}
        isDirty={persona !== (profile?.persona ?? null)}
        isSubmitting={personaSaving}
      >
        <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Kind of work">
          {PERSONA_OPTIONS.map((p) => {
            const on = persona === p.value;
            return (
              <button
                key={p.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPersona(p.value)}
                className={cn(
                  "min-h-[64px] rounded-lg border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:border-primary/40",
                )}
              >
                <span className="block text-sm font-semibold">{p.title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{p.hint}</span>
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection
        title="Business details"
        description="The name and contact info your clients see."
        onSave={saveBusiness}
        isDirty={businessForm.formState.isDirty}
        isSubmitting={businessForm.formState.isSubmitting}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <SettingsField label="Trading name" error={businessErrors.businessName?.message}>
            <Input {...businessForm.register("businessName")} />
          </SettingsField>
          <SettingsField label="Legal entity" error={businessErrors.legalName?.message}>
            <Input {...businessForm.register("legalName")} />
          </SettingsField>
          <SettingsField label="Company email" error={businessErrors.businessEmail?.message}>
            <Input type="email" {...businessForm.register("businessEmail")} />
          </SettingsField>
          <SettingsField label="Company phone" error={businessErrors.businessPhone?.message}>
            <Input type="tel" {...businessForm.register("businessPhone")} />
          </SettingsField>
          <SettingsField label="Website" error={businessErrors.website?.message}>
            <Input placeholder="https://" {...businessForm.register("website")} />
          </SettingsField>
          <SettingsField label="Business type" error={businessErrors.businessType?.message}>
            <Select
              value={businessForm.watch("businessType")}
              onValueChange={(value) =>
                businessForm.setValue("businessType", value as BusinessDetailsInput["businessType"], {
                  shouldDirty: true,
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BUSINESS_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsField>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Tax information"
        description="GSTIN, PAN, and other tax identifiers printed on invoices."
        onSave={saveTax}
        isDirty={taxForm.formState.isDirty}
        isSubmitting={taxForm.formState.isSubmitting}
      >
        <div className="flex items-start justify-between rounded-lg border p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">GST registered?</p>
            <p className="text-xs text-muted-foreground">
              Toggle on to include GSTIN on invoices and contracts.
            </p>
          </div>
          <Switch
            aria-label="GST registered"
            checked={gstRegistered}
            onCheckedChange={(value) =>
              taxForm.setValue("gstRegistered", value, { shouldDirty: true })
            }
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <SettingsField
            label="GSTIN"
            hint="15-character Goods & Services Tax identification number"
            error={taxErrors.gstin?.message}
          >
            <Input
              placeholder="29ABCDE1234F1Z5"
              disabled={!gstRegistered}
              className="font-mono uppercase"
              {...taxForm.register("gstin")}
            />
          </SettingsField>
          <SettingsField label="PAN" error={taxErrors.pan?.message}>
            <Input placeholder="ABCDE1234F" {...taxForm.register("pan")} />
          </SettingsField>
          <SettingsField label="Tax residence" error={taxErrors.country?.message}>
            <Select
              value={taxForm.watch("country")}
              onValueChange={(value) =>
                taxForm.setValue("country", value, { shouldDirty: true })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="IN">India</SelectItem>
                <SelectItem value="US">United States</SelectItem>
                <SelectItem value="GB">United Kingdom</SelectItem>
                <SelectItem value="SG">Singapore</SelectItem>
              </SelectContent>
            </Select>
          </SettingsField>
          <SettingsField label="State (for GST)" error={taxErrors.stateCode?.message}>
            <StateSelect
              name="stateCode"
              value={taxForm.watch("stateCode") ?? ""}
              onValueChange={(value) =>
                taxForm.setValue("stateCode", value, { shouldDirty: true })
              }
              placeholder="Select state"
            />
          </SettingsField>
        </div>
      </SettingsSection>

      <SettingsSection
        title="MSME (Udyam) registration"
        description="Micro and small enterprises registered on Udyam must be paid within 45 days (15 if no term is agreed), with interest at 3× the RBI bank rate if late — MSMED Act, ss. 15–16. Registration is free at udyamregistration.gov.in."
        onSave={saveMsme}
        isDirty={msmeForm.formState.isDirty}
        isSubmitting={msmeForm.formState.isSubmitting}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <SettingsField
            label="Udyam registration number"
            hint="Leave blank if you're not registered"
            error={msmeForm.formState.errors.udyamNumber?.message}
          >
            <Input
              placeholder="UDYAM-MP-23-0012345"
              className="font-mono uppercase"
              {...msmeForm.register("udyamNumber")}
            />
          </SettingsField>
          <SettingsField
            label="Category"
            hint="As shown on your Udyam certificate"
            error={msmeForm.formState.errors.udyamCategory?.message}
          >
            <Select
              value={msmeForm.watch("udyamCategory") ?? ""}
              onValueChange={(value) =>
                msmeForm.setValue("udyamCategory", value as "micro" | "small" | "medium", {
                  shouldDirty: true,
                })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="micro">Micro</SelectItem>
                <SelectItem value="small">Small</SelectItem>
                <SelectItem value="medium">Medium (no payment-term protection)</SelectItem>
              </SelectContent>
            </Select>
          </SettingsField>
        </div>
        <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">Mention interest in overdue reminders</p>
            <p className="text-xs text-muted-foreground">
              Adds one line to automatic overdue reminders saying interest is accruing under
              the MSMED Act. Off by default — it firms up the tone with clients.
            </p>
          </div>
          <Switch
            aria-label="Mention interest in overdue reminders"
            checked={msmeForm.watch("msmeInterestInReminders") ?? false}
            disabled={!msmeForm.watch("udyamNumber")}
            onCheckedChange={(v) =>
              msmeForm.setValue("msmeInterestInReminders", v, { shouldDirty: true })
            }
          />
        </div>
      </SettingsSection>

      <SettingsSection
        title="Registered address"
        description="Used on tax invoices and government-facing documents."
        onSave={saveAddress}
        isDirty={addressForm.formState.isDirty}
        isSubmitting={addressForm.formState.isSubmitting}
      >
        <SettingsField label="Street" error={addressErrors.addressLine1?.message}>
          <Textarea
            rows={2}
            className="resize-none"
            {...addressForm.register("addressLine1")}
          />
        </SettingsField>
        <SettingsField label="Address line 2" error={addressErrors.addressLine2?.message}>
          <Input {...addressForm.register("addressLine2")} />
        </SettingsField>
        <div className="grid gap-5 sm:grid-cols-3">
          <SettingsField label="City" error={addressErrors.city?.message}>
            <Input {...addressForm.register("city")} />
          </SettingsField>
          <SettingsField label="State" error={addressErrors.stateCode?.message}>
            <StateSelect
              name="addressStateCode"
              value={addressForm.watch("stateCode") ?? ""}
              onValueChange={(value) =>
                addressForm.setValue("stateCode", value, { shouldDirty: true })
              }
              placeholder="State"
            />
          </SettingsField>
          <SettingsField label="Postal code" error={addressErrors.postalCode?.message}>
            <Input {...addressForm.register("postalCode")} />
          </SettingsField>
        </div>
      </SettingsSection>
    </>
  );
}
