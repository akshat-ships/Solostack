import { cn } from "@/lib/utils";
import type { Category, Entry } from "./catalog";

export const categoryInk: Record<Category, string> = {
  Money: "text-category-money",
  Agreements: "text-category-agreements",
  "Client work": "text-category-work",
  Operations: "text-category-operations",
};

/** The bare icon, coloured by category. For menus and rows. */
export function ProductGlyph({
  product,
  className,
}: {
  product: Pick<Entry, "category" | "mark">;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden
      className={cn("size-5 shrink-0", categoryInk[product.category], className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={product.mark} />
    </svg>
  );
}

export function ProductMark({
  product,
  small = false,
}: {
  product: Pick<Entry, "category" | "mark">;
  small?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={
        "grid shrink-0 place-items-center rounded-lg bg-muted " + (small ? "size-10" : "size-12")
      }
    >
      <ProductGlyph product={product} className={small ? "size-5" : "size-6"} />
    </span>
  );
}
