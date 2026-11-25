"use client";

import * as React from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { AuthFormError } from "@/features/auth/components/auth-form-shell";
import { FieldError } from "@/features/auth/components/field-error";
import { getStateName, isValidStateCode } from "@/features/gst/state-codes";
import { saveQuickSetup, type ActionResult } from "../actions";
import type { BusinessProfile } from "../types";
import { StateSelect } from "./state-select";

/**
 * The entire onboarding on one screen.
 *
 * Asks only what the first invoice needs:
 *   - everyone: their name (printed on invoices) and, optionally, a business name
 *   - not GST-registered: their state (place of supply)
 *   - GST-registered: GSTIN (state + PAN are derived from it) and the
 *     business address a tax invoice must carry
 *
 * Signature, payment details and invoice defaults are asked at the moment
 * they're needed (creating / sending the first invoice), not up front.
 */
export function QuickSetupForm({ profile }: { profile: BusinessProfile }) {
  const [state, formAction] = useActionState<ActionResult | undefined, FormData>(
    saveQuickSetup,
    undefined,
  );
  const errs = state && !state.ok ? state.fieldErrors : undefined;
  const [gst, setGst] = React.useState<boolean>(profile.gstRegistered);
  const [gstin, setGstin] = React.useState<string>(profile.gstin ?? "");

  const gstinState = gstin.length >= 2 && isValidStateCode(gstin.slice(0, 2)) ? gstin.slice(0, 2) : null;

  return (
    <form action={formAction} className="space-y-6">
      <AuthFormError message={state && !state.ok ? state.error : null} />

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="legalName" className="text-sm font-medium">
            Your name <span className="text-destructive">*</span>
          </Label>
          <Input
            id="legalName"
            name="legalName"
            autoComplete="name"
            defaultValue={profile.legalName ?? profile.fullName}
            placeholder="As it should appear on invoices"
            required
          />
          <FieldError errors={errs} name="legalName" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="businessName" className="text-sm font-medium">
            Business name <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="businessName"
            name="businessName"
            autoComplete="organization"
            defaultValue={profile.businessName ?? ""}
            placeholder="Studio or brand name"
          />
          <FieldError errors={errs} name="businessName" />
        </div>
      </div>

      <fieldset className="space-y-2.5">
        <legend className="text-sm font-medium">Are you registered for GST?</legend>
        <div className="grid grid-cols-2 gap-2.5" role="radiogroup">
          {[
            { value: false, title: "No", hint: "Most freelancers under ₹20 lakh a year" },
            { value: true, title: "Yes", hint: "I have a GSTIN" },
          ].map((opt) => {
            const on = gst === opt.value;
            return (
              <button
                key={opt.title}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setGst(opt.value)}
                className={cn(
                  "min-h-[64px] rounded-lg border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:border-primary/40",
                )}
              >
                <span className="block text-sm font-semibold">{opt.title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{opt.hint}</span>
              </button>
            );
          })}
        </div>
        <input type="hidden" name="gstRegistered" value={gst ? "true" : "false"} />
      </fieldset>

      {gst ? (
        <div className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="gstin" className="text-sm font-medium">
              GSTIN <span className="text-destructive">*</span>
            </Label>
            <Input
              id="gstin"
              name="gstin"
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase().replace(/\s/g, ""))}
              placeholder="22AAAAA0000A1Z5"
              maxLength={15}
              autoCapitalize="characters"
              required
              className="font-mono uppercase tracking-wide"
            />
            <FieldError errors={errs} name="gstin" />
            <p className="text-xs text-muted-foreground">
              {gstinState
                ? `Registered in ${getStateName(gstinState)} — we'll use that as your state, and your PAN from the GSTIN.`
                : "Your state and PAN are read from it, so you don't type them twice."}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="addressLine1" className="text-sm font-medium">
              Business address <span className="text-destructive">*</span>
            </Label>
            <Input
              id="addressLine1"
              name="addressLine1"
              autoComplete="street-address"
              defaultValue={profile.addressLine1 ?? ""}
              placeholder="Building, street, area"
              required
            />
            <FieldError errors={errs} name="addressLine1" />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Input
                  name="city"
                  aria-label="City"
                  autoComplete="address-level2"
                  defaultValue={profile.city ?? ""}
                  placeholder="City"
                  required
                />
                <FieldError errors={errs} name="city" />
              </div>
              <Input
                name="postalCode"
                aria-label="PIN code"
                autoComplete="postal-code"
                defaultValue={profile.postalCode ?? ""}
                placeholder="PIN code"
                inputMode="numeric"
                maxLength={6}
              />
            </div>
            <p className="text-xs text-muted-foreground">GST invoices must show your registered address.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="stateCode" className="text-sm font-medium">
            Your state <span className="text-destructive">*</span>
          </Label>
          <StateSelect id="stateCode" name="stateCode" defaultValue={profile.stateCode} required placeholder="Select state" />
          <FieldError errors={errs} name="stateCode" />
          <p className="text-xs text-muted-foreground">
            Your invoices will say &ldquo;GST not applicable&rdquo;. You can switch this on later in Settings.
          </p>
        </div>
      )}

      <div className="flex flex-col-reverse items-stretch gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">Everything here can be changed later in Settings.</p>
        <SubmitButton />
      </div>
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="min-h-11 sm:min-w-[200px]">
      {pending ? "Setting up…" : "Open my dashboard"}
    </Button>
  );
}
