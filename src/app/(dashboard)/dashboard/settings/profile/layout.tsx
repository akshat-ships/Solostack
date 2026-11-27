import type { Metadata } from "next";

// The page is a client component, so its tab title lives here.
import { siteConfig } from "@/config/site";

// Keeps the "· Stackivo" suffix for the nested public-profile page.
export const metadata: Metadata = {
  title: { default: "Profile settings", template: `%s · ${siteConfig.name}` },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
