import renderImage from "@/components/marketing/social-image";
import { lookup, products } from "@/features/products/catalog";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => products.map(({ slug }) => ({ slug }));

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const product = lookup((await params).slug);
  if (!product) return new Response(null, { status: 404 });
  return renderImage(product);
}
