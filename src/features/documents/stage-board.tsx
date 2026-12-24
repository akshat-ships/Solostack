import Link from "next/link";
import { ProductTile } from "@/features/products/product-frame";
import { entry, type Slug, type Tool } from "@/features/products/catalog";

export interface StageItem {
  id: string;
  title: string;
  note: string;
  href: string;
}
export interface DocumentStage {
  title: string;
  slug: Slug | Tool["slug"];
  items: StageItem[];
}

export function DocumentStageBoard({ stages }: { stages: DocumentStage[] }) {
  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
      {stages.map((stage) => {
        const product = entry(stage.slug);
        return (
          <li key={stage.title} className="min-w-0 space-y-3">
            {product && (
              <Link
                href={product.href}
                className="flex items-center gap-3 rounded-2xl border bg-crew-reviewer-panel p-4 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring 2xl:flex-col 2xl:items-start"
              >
                <ProductTile product={product} />
                <span>
                  <span className="block font-semibold">{stage.title}</span>
                  <span className="block text-sm text-muted-foreground">{product.name}</span>
                </span>
              </Link>
            )}
            {stage.items.length === 0 && (
              <p className="px-1 text-sm text-muted-foreground">Nothing here yet.</p>
            )}
            {stage.items.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="block rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="block truncate font-semibold">{item.title}</span>
                <span className="block truncate text-sm text-muted-foreground">{item.note}</span>
              </Link>
            ))}
          </li>
        );
      })}
    </ol>
  );
}
