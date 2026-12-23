import type { Metadata } from "next";
import { ContactLayout } from "@/components/marketing/contact-page";
import { SupportTicketForm } from "@/features/support/components/support-ticket-form";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Contact Stackivo · Talk to the team",
  description:
    "Get in touch with the Stackivo team. Live chat, email, or send us a detailed message — we usually reply within a few hours during waking hours (IST).",
  alternates: { canonical: "/contact" },
  openGraph: {
    title: "Contact Stackivo",
    description:
      "Live chat, email, or send a detailed message. Replies within a few hours (IST).",
    url: `${siteConfig.url}/contact`,
  },
};

export const dynamic = "force-static";

export default function ContactPage() {
  return (
    <ContactLayout current="message">
      <SupportTicketForm showContactFields={true} channel="contact_form" />
    </ContactLayout>
  );
}
