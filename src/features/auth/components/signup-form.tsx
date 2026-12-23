"use client";

import * as React from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Crew } from "@/features/crew/crew";
import { TurnstileWidget } from "@/components/security/turnstile-widget";
import { resendVerificationAction, signupAction, type ActionResult } from "../actions";
import { AuthFormError, AuthOrSeparator } from "./auth-form-shell";
import { FieldError } from "./field-error";
import { GoogleOAuthButton } from "./google-oauth-button";

export function SignupForm({ oauthError, next }: { oauthError?: string | null; next?: string }) {
  const [state, formAction] = useActionState<ActionResult | undefined, FormData>(
    signupAction,
    undefined,
  );
  // Capture the email they typed so we can show it in the verify panel.
  const [submittedEmail, setSubmittedEmail] = React.useState<string>("");

  const succeeded = state?.ok === true;

  // Resolve OAuth error code to a user-friendly message.
  const oauthErrorMessage = oauthError ? resolveOAuthError(oauthError) : null;

  // ── After submit: show a dedicated verify-email panel ──────────────────
  if (succeeded) {
    return <VerifyEmailPanel email={submittedEmail} next={next} />;
  }

  return (
    <div className="space-y-4">
      {oauthErrorMessage && !state ? <AuthFormError message={oauthErrorMessage} /> : null}
      <DataNotice />
      <GoogleOAuthButton from="signup" next={next} />
      <p className="text-center text-sm text-muted-foreground">
        By continuing with Google you confirm you’re 18 or older and agree to our{" "}
        <a
          href="/terms"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground underline underline-offset-2"
        >
          Terms
        </a>{" "}
        and{" "}
        <a
          href="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground underline underline-offset-2"
        >
          Privacy Policy
        </a>
        .
      </p>
      <AuthOrSeparator />

      <form
        action={formAction}
        className="space-y-3.5"
        onSubmit={(e) => {
          const emailInput = (e.currentTarget as HTMLFormElement).elements.namedItem(
            "email",
          ) as HTMLInputElement | null;
          if (emailInput) setSubmittedEmail(emailInput.value.trim());
        }}
      >
        {next && <input type="hidden" name="next" value={next} />}
        <AuthFormError message={state && !state.ok ? state.error : null} />

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="fullName" className="text-sm font-medium">
              Your name
            </Label>
            <Input
              id="fullName"
              name="fullName"
              autoComplete="name"
              placeholder="As your clients know you"
              required
              className="h-11"
            />
            <FieldError errors={state && !state.ok ? state.fieldErrors : undefined} name="fullName" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-medium">
              Email
            </Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              className="h-11"
            />
            <FieldError errors={state && !state.ok ? state.fieldErrors : undefined} name="email" />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password" className="text-sm font-medium">
            Password
          </Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            required
            className="h-11"
          />
          <FieldError errors={state && !state.ok ? state.fieldErrors : undefined} name="password" />
        </div>

        {/* Explicit consent — required by India’s DPDP Act, 2023. The
            checkbox is `required`, so the browser blocks submission until
            the user actively ticks it. The value also reaches the server
            action as acceptTerms="on", and is validated + recorded server-side. */}
        <div>
          <label htmlFor="isAdult" className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input
              id="isAdult"
              name="isAdult"
              type="checkbox"
              required
              className="size-5 shrink-0 cursor-pointer accent-[hsl(var(--primary))]"
            />
            I’m 18 or older.
          </label>
          <FieldError errors={state && !state.ok ? state.fieldErrors : undefined} name="isAdult" />
        </div>
        <label htmlFor="acceptTerms" className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            id="acceptTerms"
            name="acceptTerms"
            type="checkbox"
            required
            className="size-5 shrink-0 cursor-pointer accent-[hsl(var(--primary))]"
          />
          <span>
            I agree to the{" "}
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-foreground underline underline-offset-2"
            >
              Terms of Service
            </a>{" "}
            and{" "}
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-foreground underline underline-offset-2"
            >
              Privacy Policy
            </a>
            , and consent to the processing of my personal data as described there.
          </span>
        </label>
        <FieldError errors={state && !state.ok ? state.fieldErrors : undefined} name="acceptTerms" />

        <TurnstileWidget resetSignal={state && !state.ok ? state.error : undefined} />
        <SubmitButton />
      </form>
    </div>
  );
}

const collected = [
  ["Your name and email", "To log you in and write to you about your account"],
  ["Your business and tax details", "To put on your invoices. Asked later, only if you bill here"],
  ["Your clients, invoices and agreements", "To run the products you use"],
  ["Device and login records", "To keep your account safe and fix problems"],
];

/** Shown before anything is asked, so consent is specific and informed (DPDP Act). */
function DataNotice() {
  return (
    <section aria-labelledby="data-notice" className="rounded-lg border bg-background p-4">
      <h2 id="data-notice" className="font-sans text-base font-semibold tracking-normal">
        What we collect, and why
      </h2>
      <dl className="mt-2 text-sm">
        {collected.map(([what, why]) => (
          <div key={what} className="grid gap-x-4 border-t py-2 sm:grid-cols-[1fr_1.4fr]">
            <dt className="font-semibold">{what}</dt>
            <dd className="text-muted-foreground">{why}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t pt-2 text-sm text-muted-foreground">
        We never sell it. Trusted companies handle payments, email, file storage and error reports for
        us. You can correct your details or delete your account in Settings, or{" "}
        <a href="/contact" className="font-medium text-info-strong underline underline-offset-2">
          write to us
        </a>{" "}
        to withdraw consent or complain. If we don’t fix it, you can go to the Data Protection Board of
        India.
      </p>
    </section>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="h-11 w-full text-sm font-semibold" disabled={pending}>
      {pending ? "Creating account…" : "Create account"}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Verify-email panel — shown after successful signup
// ---------------------------------------------------------------------------

function VerifyEmailPanel({ email, next }: { email: string; next?: string }) {
  const [result, resend, resending] = useActionState(resendVerificationAction, undefined);

  // Determine inbox shortcut URL from the email domain.
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  const inboxUrl =
    domain === "gmail.com" || domain === "googlemail.com"
      ? "https://mail.google.com"
      : domain === "yahoo.com" || domain === "yahoo.in"
        ? "https://mail.yahoo.com"
        : domain === "outlook.com" || domain === "hotmail.com" || domain === "live.com"
          ? "https://outlook.live.com"
          : null;

  return (
    <div className="flex flex-col items-center gap-5 py-2 text-center">
      <Crew pose="ivo-paper" className="size-28 motion-safe:animate-crew-pop" />

      {/* Heading */}
      <div className="space-y-1.5">
        <h2 className="font-display text-2xl font-bold tracking-tight">Check your email</h2>
        <p className="text-sm text-muted-foreground">We sent a verification link to</p>
        {email && (
          <p className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{email}</p>
        )}
      </div>

      <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
        Open the link in your Stackivo email to confirm your account and continue.
      </p>

      {/* Open inbox button */}
      {inboxUrl && (
        <Button asChild className="h-11 w-full gap-2">
          <a href={inboxUrl} target="_blank" rel="noopener noreferrer">
            Open inbox
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </Button>
      )}

      {/* Spam note */}
      <p className="text-xs text-muted-foreground">
        Can&apos;t find it? Check your <strong className="text-foreground">Spam</strong> or{" "}
        <strong className="text-foreground">Promotions</strong> folder.
      </p>

      <form action={resend} className="w-full space-y-2">
        <input type="hidden" name="email" value={email} />
        {next && <input type="hidden" name="next" value={next} />}
        <TurnstileWidget resetSignal={result} />
        {!resending &&
          result &&
          (result.ok ? (
            <p role="status" className="text-sm text-success-strong">
              {result.message}
            </p>
          ) : (
            <AuthFormError message={result.error} />
          ))}
        <Button
          type="submit"
          variant="outline"
          disabled={resending}
          className="min-h-11 h-auto w-full whitespace-normal"
        >
          <RefreshCw className={resending ? "animate-spin" : ""} />
          {resending ? "Requesting a link…" : "Resend verification email"}
        </Button>
      </form>
    </div>
  );
}

function resolveOAuthError(code: string): string {
  switch (code) {
    case "oauth_unavailable":
      return "Google sign-in isn't configured yet. Use email + password below.";
    case "missing_code":
      return "Google sign-in was cancelled or timed out. Please try again.";
    default: {
      const decoded = code;
      if (decoded.toLowerCase().includes("redirect_uri_mismatch")) {
        return "Google sign-in is misconfigured — the redirect URI is not authorised. Contact support.";
      }
      if (decoded.toLowerCase().includes("access_denied")) {
        return "Google sign-in was denied. Please try again or use email + password.";
      }
      return "Google sign-in failed. Please try again or use email + password below.";
    }
  }
}
