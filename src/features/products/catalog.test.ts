import test from "node:test";
import { accountantCanOpen } from "../organizations/accountant-access";
import { standaloneTarget, setupActions } from "./destination";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { products, bundles, lookup, savedProducts } from "./catalog";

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
    "/dashboard/collections/import",
  ]) {
    assert.equal(accountantCanOpen(path), false);
    assert.ok(existsSync("src/app/(dashboard)" + path + "/page.tsx"), path);
  }
});
