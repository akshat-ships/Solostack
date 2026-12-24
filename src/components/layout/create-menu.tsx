"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { entry, productOf } from "@/features/products/catalog";
import { ProductGlyph } from "@/features/products/mark";
import { useChosen } from "@/features/products/workspace-menu";
import { useProfile } from "@/features/profile/context";

const actions = [
  ["Unpaid work", "collectant", "#add"],
  ["Offer to check", "negotiator", "#add"],
  ["Terms to check", "reviewer", "#add"],
  ["Invoice", "invoices", "/new"],
  ["Proposal", "proposals", "?create=1"],
  ["Contract", "contracts", "/new"],
  ["Client", "clients", "?create=1"],
  ["Project", "projects", "?create=1"],
] as const;

/** Starts something new in the products someone has chosen. */
export function CreateMenu() {
  const { profile } = useProfile();
  const chosen = useChosen(profile?.persona ?? null);
  const shown = actions.filter(([, slug]) => chosen.includes(productOf(slug)!.slug));
  if (!shown.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label="Create new"
          className="w-11 px-0 sm:w-auto sm:px-3.5 max-sm:h-11"
        >
          <Plus />
          <span className="hidden sm:inline">New</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {shown.map(([title, slug, path]) => {
          const product = entry(slug)!;
          return (
            <DropdownMenuItem asChild key={slug} className="min-h-11 gap-3">
              <Link href={product.href + path}>
                <ProductGlyph product={product} />
                {title}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
