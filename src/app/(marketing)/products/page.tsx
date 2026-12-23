import { ProductExplorer } from "@/features/products/explorer";
const description =
  "Explore Stackivo workspaces for getting paid, agreeing terms and managing client work.";
export const metadata = {
  title: "Products",
  description,
  alternates: { canonical: "/products" },
  openGraph: {
    title: "Products · Stackivo",
    description,
    url: "/products",
    images: ["/opengraph-image"],
    siteName: "Stackivo",
  },
  twitter: {
    title: "Products · Stackivo",
    description,
    images: ["/twitter-image"],
    card: "summary_large_image" as const,
  },
};
export default function Products() {
  return (
    <div className="mx-auto max-w-7xl px-5 py-12 sm:px-10 sm:py-20">
      <ProductExplorer />
    </div>
  );
}
