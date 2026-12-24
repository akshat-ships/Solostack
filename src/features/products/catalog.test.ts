import test from "node:test";
import { accountantCanOpen } from "../organizations/accountant-access";
import { standaloneTarget, setupActions } from "./destination";
import { parseSnapshot } from "./shortcut-state";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import {
  products,
  bundles,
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
  for (const bundle of bundles) assert.ok(bundle.ids.every((id) => lookup(id)));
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
  for (const { ids } of bundles)
    for (const id of ids) {
      const next = nextProduct(lookup(id)!, ids);
      assert.ok(next.product.slug !== id);
      assert.equal(next.added, ids.includes(next.product.slug));
    }
  // Meetings leads to projects, then time, then invoices.
  assert.equal(nextProduct(lookup("meetings")!, ["meetings", "invoices"]).product.slug, "invoices");
  assert.deepEqual(nextProduct(lookup("clients")!, ["clients"]), {
    product: lookup("meetings"),
    why: lookup("clients")!.why,
    added: false,
  });
  assert.equal(nextProduct(lookup("clients")!, null).added, true);
});

test("every bundle's products hand something to each other", () => {
  assert.equal(new Set(handovers.map((h) => h.from + h.to)).size, handovers.length);
  for (const bundle of bundles) assert.ok(handoversFor(bundle.ids).length > 0, bundle.name);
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
