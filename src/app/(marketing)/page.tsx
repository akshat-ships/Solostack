import type { Metadata } from "next";
import { Hero } from "@/components/marketing/home/hero";
import { RecoveryHome, recoveryQuestions } from "@/components/marketing/home/recovery-home";
import { SitePage } from "@/components/marketing/site";
import { getMarketingAuthState } from "@/features/marketing/auth-state";
import { siteConfig } from "@/config/site";

const title = "Payment recovery and client work for creators and freelancers";
export const metadata: Metadata = {
  title,
  description: siteConfig.description,
  alternates: { canonical: "/" },
  openGraph: {
    title,
    description: siteConfig.description,
    url: siteConfig.url,
    images: [siteConfig.ogImage],
  },
  twitter: {
    title,
    description: siteConfig.description,
    card: "summary_large_image",
    images: ["/twitter-image"],
  },
};

export default async function LandingPage() {
  const authState = await getMarketingAuthState();

  return (
    <>
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "Stackivo",
            applicationCategory: "BusinessApplication",
            applicationSubCategory: "FreelanceManagement",
            operatingSystem: "Web",
            description: siteConfig.description,
            url: siteConfig.url,
          }),
        }}
      />
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: recoveryQuestions.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          }),
        }}
      />
      <SitePage>
        <Hero authState={authState} />
        <RecoveryHome signedIn={authState.isAuthenticated} />
      </SitePage>
    </>
  );
}
