import test from "node:test";
import { accountantCanOpen } from "../organizations/accountant-access";
import { standaloneTarget, setupActions } from "./destination";
import { pagesOf } from "./pages";
import { parseSnapshot } from "./shortcut-state";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import {
  products,
  tools,
  toolsIn,
  entry,
  productOf,
  chosenSet,
  lookup,
  savedProducts,
  handovers,
  handoversFor,
  nextProduct,
  suggestionsFor,
} from "./catalog";

test("every catalog entry has a distinct mark, a working workspace route and a related product", () => {
  assert.equal(products[0].slug, "collectant");
  assert.equal(new Set(products.map((p) => p.mark)).size, products.length);
  assert.equal(new Set(products.map((p) => p.slug)).size, products.length);
  for (const product of products) {
    assert.equal(standaloneTarget(product.href), product.href);
    const group = accountantCanOpen(product.href) ? "(finance)" : "(standalone)";
    assert.ok(existsSync("src/app/" + group + product.href + "/page.tsx"), product.href);
    assert.ok(lookup(product.next));
    assert.notEqual(product.next, product.slug);
    assert.ok(product.steps.every((s) => s.length > 0));
  }
});

test("personal shortcuts ignore corrupt, unknown, duplicated and non-product values", () => {
  assert.equal(savedProducts(null), null);
  assert.equal(savedProducts("{"), null);
  assert.equal(savedProducts('{"role":"owner"}'), null);
  assert.deepEqual(savedProducts('["reviewer","/admin","collectant","reviewer",null]'), [
    "collectant",
    "reviewer",
  ]);
  assert.deepEqual(savedProducts("[]"), []);
});

test("a menu saved before Collections joined Collectant still opens", () => {
  assert.equal(lookup("collections"), undefined);
  assert.deepEqual(savedProducts('["collections","invoices"]'), ["collectant", "invoices"]);
  assert.deepEqual(parseSnapshot({ product_ids: ["collectant", "collections"], revision: 2 }), {
    ids: ["collectant"],
    revision: 2,
  });
  assert.equal(parseSnapshot({ product_ids: ["constructor"], revision: 2 }), null);
});

test("the line-up is eight products, and every old product still opens inside one of them", () => {
  assert.equal(products.length, 8);
  const names = (slug: Parameters<typeof toolsIn>[0]) => toolsIn(slug).map((t) => t.slug);
  assert.deepEqual(names("invoices"), ["compliance"]);
  assert.deepEqual(names("documents"), [
    "lead-forms",
    "questionnaires",
    "proposals",
    "contracts",
    "welcome",
    "templates",
  ]);
  assert.deepEqual(names("clients"), ["projects", "time", "meetings", "portal"]);
  for (const t of tools) {
    assert.equal(lookup(t.slug), undefined);
    assert.equal(productOf(t.slug)!.slug, t.within);
    assert.equal(standaloneTarget(t.href), t.href);
    const group = accountantCanOpen(t.href) ? "(finance)" : "(standalone)";
    assert.ok(existsSync("src/app/" + group + t.href + "/page.tsx"), t.href);
  }
  const marks = [...products, ...tools].map((p) => p.mark);
  assert.equal(new Set(marks).size, marks.length);
  assert.equal(entry("constructor"), undefined);
  // A menu saved with the old line-up keeps every product it needs, once each.
  assert.deepEqual(savedProducts('["contracts","time","projects","proposals","compliance"]'), [
    "invoices",
    "documents",
    "clients",
  ]);
  assert.deepEqual(parseSnapshot({ product_ids: ["clients", "projects", "pulse"], revision: 3 }), {
    ids: ["clients", "pulse"],
    revision: 3,
  });
});

test("each product's sidebar lists only pages that exist, and covers every tool inside it", () => {
  const roots = ["(finance)", "(standalone)", "(dashboard)"];
  for (const p of products) {
    const pages = pagesOf(p.slug, { chosen: ["invoices"], orgId: "[orgId]" }).flatMap((g) => g.items);
    assert.equal(new Set(pages.map((i) => i.href)).size, pages.length, p.slug);
    for (const { href } of pages) {
      const path = href.split(/[#?]/)[0];
      assert.ok(
        roots.some((r) => existsSync("src/app/" + r + path + "/page.tsx")),
        href,
      );
      assert.equal(productOf(path.split("/")[2])!.slug, p.slug, href);
    }
    for (const t of toolsIn(p.slug))
      assert.ok(
        pages.some((i) => i.href === t.href),
        t.slug,
      );
  }
});

test("settings, help and notifications never wait for business details", () => {
  for (const page of ["dashboard/settings/profile", "dashboard/notifications", "help"])
    assert.ok(existsSync("src/app/(account)/" + page + "/page.tsx"), page);
});

test("accountant navigation cannot reach private products through a reused layout", () => {
  const base = "src/app/(finance)";
  const pages = readdirSync(base, { recursive: true, encoding: "utf8" }).filter((f) =>
    f.endsWith("/page.tsx"),
  );
  assert.ok(pages.length >= 4);
  for (const file of pages) {
    const path = "/" + file.slice(0, -"/page.tsx".length);
    assert.equal(accountantCanOpen(path), true, path);
  }
  for (const path of setupActions) {
    assert.ok(existsSync("src/app/(dashboard)" + path + "/page.tsx"), path);
  }
  for (const path of [
    "/dashboard/invoices/[id]/edit",
    "/dashboard/invoices/new",
    "/dashboard/collectant/bank",
  ]) {
    assert.equal(accountantCanOpen(path), false);
    assert.ok(existsSync("src/app/(dashboard)" + path + "/page.tsx"), path);
  }
});

test("a bundle leads around itself before suggesting a product someone doesn't have", () => {
  for (const ids of [["collectant", "invoices"], ["collectant", "negotiator", "reviewer"]] as const)
    for (const id of ids) {
      const next = nextProduct(lookup(id)!, ids);
      assert.ok(next.product.slug !== id);
      assert.equal(next.added, (ids as readonly string[]).includes(next.product.slug));
    }
  // Organizations leads to clients, then documents.
  assert.equal(
    nextProduct(lookup("organizations")!, ["organizations", "documents"]).product.slug,
    "documents",
  );
  assert.deepEqual(nextProduct(lookup("clients")!, ["clients"]), {
    product: lookup("documents"),
    why: lookup("clients")!.why,
    added: false,
  });
  assert.equal(nextProduct(lookup("clients")!, null).added, true);
});

test("every bundle's products hand something to each other", () => {
  assert.equal(new Set(handovers.map((h) => h.from + h.to)).size, handovers.length);
  assert.ok(handoversFor(["collectant", "negotiator", "reviewer"]).length > 0);
  assert.deepEqual(handoversFor(["invoices"]), []);
});

test("suggestions fit what someone has, never repeat it, and stay short", () => {
  assert.deepEqual(
    suggestionsFor(["collectant"]).map((s) => s.slug),
    ["negotiator", "clients", "invoices"],
  );
  for (const p of products) {
    const ideas = suggestionsFor([p.slug]);
    assert.ok(ideas.length >= 1 && ideas.length <= 3, p.slug);
    assert.ok(ideas.every((s) => s.slug !== p.slug && s.why));
  }
  assert.deepEqual(suggestionsFor([]), []);
  assert.deepEqual(suggestionsFor(products.map((p) => p.slug)), []);
});

test("a set link keeps any mix of real products and nothing else", () => {
  assert.deepEqual(chosenSet("pulse,collectant"), ["pulse", "collectant"]);
  assert.deepEqual(chosenSet("pulse%2Ccollectant"), ["pulse", "collectant"]);
  for (const bad of [undefined, "", "bogus", "collectant,bogus", "collectant,collectant", "/admin"])
    assert.equal(chosenSet(bad), undefined);
});
