import type { Product } from "./catalog";
const tones = {
  Money: "bg-primary text-primary-foreground",
  Agreements: "bg-foreground text-background",
  "Client work": "bg-success-strong text-background",
  Operations: "bg-warning-strong text-background",
};
export function ProductMark({ product, small = false }: { product: Product; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={
        "inline-grid shrink-0 place-items-center rounded-lg " +
        tones[product.category] +
        (small ? " size-9" : " size-12")
      }
    >
      <svg
        viewBox="0 0 32 32"
        className={small ? "size-6" : "size-8"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={product.mark} />
      </svg>
    </span>
  );
}
