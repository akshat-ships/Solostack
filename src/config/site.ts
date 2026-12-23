export const siteConfig = {
  name: "Stackivo",
  description:
    "Track overdue client payments with Collectant. Choose the Stackivo tools you need for offers, contracts, invoicing and client work.",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ogImage: "/opengraph-image",
  links: {
    twitter: "https://twitter.com/stackivo",
    github: "https://github.com/stackivo",
  },
} as const;

export type SiteConfig = typeof siteConfig;
