import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DeleteAccountCard } from "./account-security-card";
import { SettingsPageHeader, SettingsSection, SettingsToggleRow } from "./settings-section";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

const mail = (to: string, subject: string) => `mailto:${to}?subject=${encodeURIComponent(subject)}`;

/** Only rights a person can really use today. Anything handled by hand opens an email. */
export function DataAndConsent({ consent }: { consent: { version: string; at: string } | null }) {
  return (
    <>
      <SettingsPageHeader
        pose="ivo-paper"
        title="Your data and consent"
        description="What you agreed to, what we hold, and how to change either."
      />

      <SettingsSection title="What you agreed to">
        {consent ? (
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
            <p>
              <Link href="/terms" className="underline underline-offset-4">
                Terms
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="underline underline-offset-4">
                Privacy Policy
              </Link>
              , version {day(consent.version)}
            </p>
            <p className="font-semibold">Agreed {day(consent.at)}</p>
          </div>
        ) : (
          <p className="text-muted-foreground">
            We couldn’t find a record of your agreement. Write to us and we’ll check it for you.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          This keeps your account running. To withdraw it, delete your account below.
        </p>
      </SettingsSection>

      <SettingsSection title="Your rights">
        <div>
          <SettingsToggleRow
            label="Get a copy of your data"
            description="Ask by email. We answer within 30 days."
          >
            <Button asChild variant="outline" size="sm">
              <a href={mail("support@stackivo.me", "A copy of my data")}>Ask for a copy</a>
            </Button>
          </SettingsToggleRow>
          <SettingsToggleRow label="Correct something" description="Your profile and business details.">
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/settings/profile">Edit</Link>
            </Button>
          </SettingsToggleRow>
          <SettingsToggleRow
            label="Connected accounts"
            description="Disconnect Google or anything else you’ve linked."
          >
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/settings/integrations">Manage</Link>
            </Button>
          </SettingsToggleRow>
          <SettingsToggleRow label="Make a complaint" description="Goes to our Grievance Officer.">
            <Button asChild variant="outline" size="sm">
              <a href={mail("grievance@stackivo.me", "Complaint about my data")}>Write to us</a>
            </Button>
          </SettingsToggleRow>
        </div>
        <p className="text-sm text-muted-foreground">
          Not happy with our answer? You can complain to the Data Protection Board of India.
        </p>
      </SettingsSection>

      <div className="grid gap-5 xl:grid-cols-2">
        <SettingsSection title="Who else handles your data">
          <dl className="divide-y">
            {[
              ["Supabase", "Database, Germany"],
              ["Cloudflare", "Files, EU"],
              ["Razorpay", "Payments, India"],
              ["Brevo", "Emails, EU"],
            ].map(([name, what]) => (
              <div key={name} className="flex justify-between gap-4 py-3 first:pt-0">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="text-right font-semibold">{what}</dd>
              </div>
            ))}
          </dl>
          <Link href="/privacy" className="inline-block text-sm underline underline-offset-4">
            See the full list
          </Link>
        </SettingsSection>
        <SettingsSection title="Your clients’ data">
          <p className="text-muted-foreground">
            You decide what to store about your clients. We only handle it for you.
          </p>
          <p className="text-muted-foreground">
            If a client asks what you hold or wants it removed, open their page in{" "}
            <Link href="/dashboard/clients" className="text-foreground underline underline-offset-4">
              Clients
            </Link>
            . Keep the invoices you’ve issued, because you need them for tax.
          </p>
        </SettingsSection>
      </div>

      <DeleteAccountCard />
    </>
  );
}
