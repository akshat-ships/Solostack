"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MobileWorkspace } from "../deals/mobile-workspace";
import { LayoutDashboard, LayoutGrid, Menu } from "lucide-react";
import { useMobileNav } from "@/components/layout/mobile-nav-context";
import { navigateDeal, useDealHash } from "../deals/use-deal-navigation";
import { useProductMenu } from "./workspace-menu";

const tab =
  "flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground hover:bg-accent aria-[current=page]:text-primary";

export function MobileProductBar() {
  const { active, groups } = useProductMenu(null);
  const drawer = useMobileNav();
  const hash = useDealHash();
  const path = usePathname();
  const router = useRouter();
  const mode = path === "/dashboard/products" ? "products" : active?.slug;
  if (mode === "products" || mode === "collectant" || mode === "negotiator" || mode === "reviewer") {
    return (
      <MobileWorkspace
        mode={mode}
        view={mode === "products" ? mode : hash.slice(1)}
        go={(target) => {
          if (target === "menu") return drawer.setOpen(true);
          if (target === "products" || target === "collectant") {
            if (mode === target) window.scrollTo(0, 0);
            else router.push("/dashboard/" + target);
            return;
          }
          navigateDeal(target === "add" ? "new" : target);
          window.scrollTo(0, 0);
        }}
      />
    );
  }
  const action = groups[0]?.items[1];
  if (!active) return null;
  return (
    <nav
      aria-label="Product navigation"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <Link href={active.href} className={tab}>
        <LayoutDashboard className="size-5" />
        Overview
      </Link>
      {action && (
        <Link className={tab} href={action.href}>
          <action.icon className="size-5" />
          {action.title}
        </Link>
      )}
      <Link className={tab} href="/dashboard/products">
        <LayoutGrid className="size-5" />
        Products
      </Link>
      <button className={tab} aria-expanded={drawer.open} onClick={drawer.toggle}>
        <Menu className="size-5" />
        More
      </button>
    </nav>
  );
}
