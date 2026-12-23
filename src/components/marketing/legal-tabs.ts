const pages = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Refunds", href: "/refund-policy" },
];
export const legalTabs = (href: string) => pages.map((p) => ({ ...p, current: p.href === href }));
