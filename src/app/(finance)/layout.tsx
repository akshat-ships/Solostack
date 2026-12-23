import { ProductShell } from "@/components/layout/product-shell";

export default function ProductLayout({ children }: { children: React.ReactNode }) {
  return <ProductShell allowAccountant>{children}</ProductShell>;
}
