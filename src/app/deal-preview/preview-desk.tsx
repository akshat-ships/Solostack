"use client";

import { useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  ChevronsUpDown,
  Files,
  LayoutGrid,
  Menu,
  Plus,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { navigateDeal, useDealHash } from "@/features/deals/use-deal-navigation";
import { sections, type DeskMode } from "@/features/deals/sections";
import { shortDate } from "@/features/deals/form";
import { MobileWorkspace } from "@/features/deals/mobile-workspace";
import { DealDesk } from "@/features/deals/desk";
import { lookup, type Slug } from "@/features/products/catalog";
import { ProductGlyph, ProductMark } from "@/features/products/mark";
import { ProductExplorer } from "@/features/products/explorer";
import { useBundle } from "@/features/products/preferences";
import { PreviewTheme } from "./theme";
import { initial, on } from "./sample";

const label = "mb-1 px-3 text-xs font-medium text-sidebar-muted";
const link =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-hover hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground";
const sample = (s: Slug): s is DeskMode => s === "collectant" || s === "reviewer" || s === "negotiator";

export function PreviewDesk({
  empty = false,
  start = "collectant",
}: { empty?: boolean; start?: DeskMode } = {}) {
  const [offset, setOffset] = useState(0);
  const [session, setSession] = useState(0);
  const [mode, setMode] = useState<DeskMode>(start);
  const [info, setInfo] = useState<Slug>();
  const drawer = useRef<HTMLDialogElement>(null);
  const product = lookup(mode)!;
  const { ids } = useBundle("sample");
  const pinned = (ids ?? ["collectant" as const]).filter((id) => id !== mode);
  const date = new Date(Date.parse(on) + offset * 86400000).toISOString().slice(0, 10);
  const view = useDealHash().slice(1);
  const catalog = view === "products";
  const links =
    mode === "collectant"
      ? sections.filter((s) => !s.id || s.menu || s.id === "outcomes" || s.id === "limits")
      : [
          { id: "", title: "Offers", icon: Files },
          { id: "add", title: "New offer", icon: Plus },
          { id: "cases", title: "All deals", icon: LayoutGrid },
        ];
  const current =
    links.find((s) => s.id === view)?.title ??
    (catalog
      ? "Products"
      : view === "add"
        ? "Add work"
        : view === "import"
          ? "Import"
          : view === "terms"
            ? "Offers & terms"
            : "Case details");
  function go(id: string) {
    setInfo(undefined);
    drawer.current?.close();
    navigateDeal(id === "add" ? "new" : id);
    window.scrollTo(0, 0);
  }
  function open(slug: Slug) {
    if (!sample(slug)) {
      go("products");
      setInfo(slug);
      return;
    }
    setMode(slug);
    go("");
  }
  const rail = (
    <div data-surface="sidebar" className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-[76px] shrink-0 items-center gap-2 border-b border-sidebar-border px-5">
        <button
          onClick={() => go("products")}
          aria-label="Switch products"
          className="flex min-h-11 flex-1 items-center gap-3 text-left"
        >
          <ProductGlyph product={product} className="size-7" />
          <span className="flex-1">
            <span className="block font-display text-lg font-bold tracking-tight text-sidebar-accent-foreground">
              {product.name}
            </span>
            <span className="block text-xs text-sidebar-muted">by Stackivo</span>
          </span>
          <ChevronsUpDown className="hidden size-4 text-sidebar-muted lg:block" />
        </button>
        <button
          className="grid size-11 place-items-center lg:hidden"
          aria-label="Close menu"
          onClick={() => drawer.current?.close()}
        >
          <X className="size-5" />
        </button>
      </div>
      <nav aria-label="Workspace" className="flex-1 space-y-7 overflow-y-auto px-3 py-7">
        <section>
          <h2 className={label}>{mode === "collectant" ? "Money" : "Agreements"}</h2>
          <div className="space-y-1">
            {links.map(({ id, title, icon: Icon }) => (
              <button
                key={id}
                aria-current={view === id ? "page" : undefined}
                className={link}
                onClick={() => go(id)}
              >
                <Icon className="size-[18px]" />
                {title}
              </button>
            ))}
          </div>
        </section>
        {mode === "collectant" && (
          <section>
            <h2 className={label}>Tools</h2>
            <button
              className={link}
              onClick={() => go("import")}
              aria-current={view === "import" ? "page" : undefined}
            >
              <Upload className="size-[18px]" />
              Import balances
            </button>
            <button
              className={link}
              onClick={() => go("terms")}
              aria-current={view === "terms" ? "page" : undefined}
            >
              <Files className="size-[18px]" />
              Offers & terms
            </button>
          </section>
        )}
        <section>
          <h2 className={label}>My bundle</h2>
          {pinned.map((id) => (
            <button key={id} className={link} onClick={() => open(id)}>
              <ProductGlyph product={lookup(id)!} />
              {lookup(id)!.name}
              {!sample(id) && <span className="ml-auto text-xs">Info</span>}
            </button>
          ))}
          <button
            className={link}
            onClick={() => go("products")}
            aria-current={catalog ? "page" : undefined}
          >
            <LayoutGrid className="size-[18px]" />
            All products
          </button>
        </section>
      </nav>
      {!pinned.some((s) => s === product.next) && (
        <div className="mx-4 mb-6 space-y-1 rounded-lg bg-sidebar-hover px-4 py-3">
          <p className="pt-1 text-sm leading-relaxed text-sidebar-foreground">{product.why}</p>
          <button
            className="flex min-h-11 items-center gap-2 text-sm font-semibold text-sidebar-accent-foreground"
            onClick={() => open(lookup(product.next)!.slug)}
          >
            Try {lookup(product.next)!.name}
            <ArrowUpRight className="size-4" />
          </button>
        </div>
      )}
      <div className="flex items-center gap-3 border-t border-sidebar-border px-6 py-5 text-sm text-sidebar-foreground">
        <span className="size-2 rounded-full bg-success" />
        Sample workspace
      </div>
    </div>
  );
  return (
    <div
      data-surface="workspace"
      className="flex min-h-dvh bg-background pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:pb-0"
    >
      <aside className="sticky top-0 hidden h-dvh w-[244px] shrink-0 lg:block">{rail}</aside>
      <dialog
        ref={drawer}
        aria-label="Workspace navigation"
        className="m-0 h-dvh max-h-none w-[min(86vw,310px)] p-0 backdrop:bg-foreground/50"
      >
        {rail}
      </dialog>
      <div className="min-w-0 flex-1">
        <header className="flex min-h-[76px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 sm:px-7 xl:px-10">
          <div className="flex items-center gap-2 text-sm">
            <button
              aria-label="Open menu"
              onClick={() => drawer.current?.showModal()}
              className="grid size-11 place-items-center lg:hidden"
            >
              <Menu className="size-5" />
            </button>
            <button className="flex min-h-11 items-center gap-2 font-semibold" onClick={() => go("")}>
              <span className="lg:hidden">
                <ProductMark product={product} small />
              </span>
              {product.name}
            </button>
            <ChevronRight className="size-4 text-muted-foreground" />
            <span className="text-muted-foreground">{current}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarDays className="size-4" />
              Sample · {shortDate(date)}
            </span>
            <Button
              variant="ghost"
              className="px-2 text-info-strong"
              size="lg"
              onClick={() => setOffset((day) => day + 1)}
            >
              Next day
            </Button>
            <Button
              variant="ghost"
              className="w-11 p-0"
              aria-label="Reset sample"
              title="Reset sample"
              size="lg"
              onClick={() => {
                navigateDeal("", true);
                setSession((n) => n + 1);
                setOffset(0);
                setMode("collectant");
              }}
            >
              <RotateCcw />
            </Button>
            <div className="hidden md:block">
              <PreviewTheme />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[88rem] px-4 py-4 sm:px-7 xl:px-10">
          {catalog && (
            <ProductExplorer
              key={info ?? "catalog"}
              initialDetail={info}
              scope="sample"
              preview
              openSample={open}
            />
          )}
          <div hidden={catalog}>
            <DealDesk mode={mode} key={session} initial={empty ? [] : initial} today={date} />
          </div>
          <div className="mt-6 flex justify-center md:hidden">
            <PreviewTheme />
          </div>
        </main>
      </div>
      <MobileWorkspace
        mode={catalog ? "products" : mode}
        view={view}
        go={(id) => {
          if (id === "menu") return drawer.current?.showModal();
          if (id === "collectant") return open("collectant");
          go(id);
        }}
      />
    </div>
  );
}
