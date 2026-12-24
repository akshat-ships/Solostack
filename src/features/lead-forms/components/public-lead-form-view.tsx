"use client";

import * as React from "react";
import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitPublicLeadAction, type LeadFormActionResult } from "../actions";
import {
  LEAD_FORM_COUNTRIES,
  countryForLeadForm,
  normalizeLeadPhone,
} from "../countries";
import {
  CUSTOM_FIELD_PREFIX,
  normalizeLeadFields,
  type LeadFormField,
} from "../fields";
import type { LeadFormRecord } from "../server";
import { ClientShell } from "@/features/share/components/client-shell";
import { StepBar } from "@/features/share/components/step-bar";

export function PublicLeadFormView({
  form,
  senderName,
  logoUrl,
  whiteLabel = false,
}: {
  form: LeadFormRecord;
  senderName: string;
  logoUrl?: string | null;
  whiteLabel?: boolean;
}) {
  const [state, action, pending] = useActionState<
    LeadFormActionResult<{ projectId: string }> | undefined,
    FormData
  >(submitPublicLeadAction, undefined);
  const [country, setCountry] = React.useState("IN");
  const [phone, setPhone] = React.useState("");
  const [step, setStep] = React.useState(0);
  const formRef = React.useRef<HTMLFormElement>(null);

  const fields = React.useMemo(
    () => normalizeLeadFields((form as { fields?: unknown }).fields),
    [form],
  );
  const selectedCountry = countryForLeadForm(country);
  const fullPhone = normalizeLeadPhone(phone, country);
  const last = step === fields.length - 1;

  // A rejected answer may be on a question that is no longer showing.
  const [seenState, setSeenState] = React.useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (state && !state.ok) {
      const bad = fields.findIndex((field) => state.fieldErrors?.[field.name]?.[0]);
      if (bad >= 0) setStep(bad);
    }
  }

  const control = (index: number) =>
    formRef.current?.querySelector<HTMLInputElement>(
      `[data-step="${index}"] :is(input, textarea, select)`,
    );

  const goTo = (index: number) => {
    setStep(index);
    requestAnimationFrame(() => control(index)?.focus());
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = control(step);
    if (input && !input.reportValidity()) return;
    if (!last) return goTo(step + 1);
    const data = new FormData(event.currentTarget);
    React.startTransition(() => action(data));
  };

  return (
    <ClientShell senderName={senderName} logoUrl={logoUrl} accent={form.brand_color} aside={form.name} narrow whiteLabel={whiteLabel}>
      {state?.ok ? (
        <div className="py-12">
          <CheckCircle2 className="h-10 w-10 text-success-strong" />
          <h1 className="page-title mt-5">Sent, thank you</h1>
          <p className="mt-2 text-muted-foreground">Your details are with {senderName}, who can now reply to you.</p>
        </div>
      ) : (
        <form ref={formRef} onSubmit={onSubmit} noValidate className="py-4">
          <input type="hidden" name="formId" value={form.id} />
          <input type="hidden" name="phone" value={fullPhone} />
          <input type="hidden" name="currency" value={selectedCountry.currency} />
          {/* Honeypot: hidden from humans, catches bots that fill every field. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="absolute left-[-9999px] h-0 w-0 opacity-0"
          />
          {!fields.some((field) => field.name === "country") ? (
            <input type="hidden" name="country" value={country} />
          ) : null}

          <h1 className="text-lg font-bold">{form.title}</h1>
          {form.description ? (
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{form.description}</p>
          ) : null}
          <div className="mb-8 mt-6">
            <StepBar step={step + 1} of={fields.length} />
          </div>

          {/* Every question stays in the form so its answer is sent; only one shows. */}
          {fields.map((field, index) => (
            <div key={field.name} data-step={index} hidden={index !== step}>
              <FieldControl
                field={field}
                state={state}
                country={country}
                setCountry={setCountry}
                phone={phone}
                setPhone={setPhone}
                currency={selectedCountry.currency}
                phoneCode={selectedCountry.phoneCode}
              />
            </div>
          ))}

          {state && !state.ok ? (
            <p role="alert" className="mt-4 rounded-lg bg-destructive-subtle px-4 py-3 text-sm text-destructive-strong">
              {state.error}
            </p>
          ) : null}

          <div className="mt-6 flex gap-3">
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Sending…" : last ? `Send to ${senderName}` : "Next"}
            </Button>
            {step > 0 ? (
              <Button type="button" size="lg" variant="outline" onClick={() => goTo(step - 1)}>
                Back
              </Button>
            ) : null}
          </div>
          <p className="mt-6 text-xs text-muted-foreground">Your details go only to {senderName}.</p>
        </form>
      )}
    </ClientShell>
  );
}

function FieldControl({
  field,
  state,
  country,
  setCountry,
  phone,
  setPhone,
  currency,
  phoneCode,
}: {
  field: LeadFormField;
  state: LeadFormActionResult<{ projectId: string }> | undefined;
  country: string;
  setCountry: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  currency: string;
  phoneCode: string;
}) {
  const error = fieldError(state, field.name);
  const inputName = field.custom ? `${CUSTOM_FIELD_PREFIX}${field.name}` : field.name;

  // Country — special select that also drives currency + phone prefix.
  if (field.name === "country") {
    return (
      <Field label={field.label} required={field.required}>
        <select
          name="country"
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          required={field.required}
        >
          {LEAD_FORM_COUNTRIES.map((item) => (
            <option key={item.code} value={item.code}>
              {item.name}
            </option>
          ))}
        </select>
        <span className="block text-sm text-muted-foreground">
          Currency: <span className="font-medium">{currency}</span>
        </span>
      </Field>
    );
  }

  // Phone — special input with the selected country's dial code.
  if (field.name === "phone") {
    return (
      <Field label={field.label} required={field.required}>
        <div className="flex h-12 rounded-lg border border-input bg-card focus-within:ring-2 focus-within:ring-ring">
          {phoneCode ? (
            <span className="inline-flex min-w-14 items-center justify-center border-r px-3 text-sm font-medium text-muted-foreground">
              {phoneCode}
            </span>
          ) : null}
          <Input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            type="tel"
            placeholder={phoneCode ? "Phone number" : "+ country code and number"}
            autoComplete="tel"
            required={field.required}
            className="h-full flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0"
          />
        </div>
      </Field>
    );
  }

  // Textarea (project + custom textarea questions) — full width.
  if (field.type === "textarea") {
    return (
      <Field label={field.label} required={field.required} error={error}>
        <Textarea
          name={inputName}
          rows={field.name === "project" ? 6 : 4}
          className="bg-card text-base"
          placeholder={
            field.name === "project"
              ? "Example: a website redesign, landing page, dashboard UI, or monthly support..."
              : undefined
          }
          required={field.required}
        />
      </Field>
    );
  }

  // Everything else — a plain input of the right type.
  return (
    <Field label={field.label} required={field.required} error={error}>
      <Input
        name={inputName}
        type={field.type === "email" ? "email" : "text"}
        autoComplete={autoCompleteFor(field.name)}
        required={field.required}
        className="h-12 bg-card text-base"
      />
    </Field>
  );
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-4">
      <span className="page-title block text-balance text-4xl sm:text-5xl">
        {label}
        {required ? null : <span className="ml-2 text-base font-medium text-muted-foreground">Optional</span>}
      </span>
      {children}
      {error ? <span className="block text-sm text-destructive-strong">{error}</span> : null}
    </label>
  );
}

function fieldError(
  state: LeadFormActionResult<{ projectId: string }> | undefined,
  key: string,
): string | undefined {
  return state?.ok === false ? state.fieldErrors?.[key]?.[0] : undefined;
}

function autoCompleteFor(name: string): string | undefined {
  if (name === "name") return "name";
  if (name === "email") return "email";
  if (name === "company") return "organization";
  return undefined;
}
