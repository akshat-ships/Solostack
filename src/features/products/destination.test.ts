import { test } from "node:test";
import assert from "node:assert/strict";
import {
  businessSetupTarget,
  standaloneTarget,
  afterAuth,
  afterSetup,
  marketingTarget,
  invoiceForClient,
  productPages,
  pageSignup,
  productEntry,
  setHref,
  setupActions,
} from "./destination";
import { products, tools, type Slug } from "./catalog";

const sets: Slug[][] = [["collectant"], ["collectant", "negotiator", "reviewer"], ["pulse", "clients"]];

test("new and returning users can reach each workspace, suggested product and set without business setup", () => {
  for (const target of [
    ...products.map((p) => p.href),
    ...tools.map((t) => t.href),
    ...products.map((p) => "/dashboard/products?product=" + p.slug),
    ...sets.map(setHref),
    "/dashboard/products",
  ]) {
    const signup = new URL(productEntry(target, false), "https://example.invalid");
    assert.equal(signup.pathname, "/signup");
    const entry = afterAuth(signup.searchParams.get("next")!);
    assert.equal(entry, productEntry(target, true));
    assert.equal(entry, target);
    assert.equal(standaloneTarget(entry), target);
  }
});
test("setup only redirects to known products and preserves other auth paths outside setup", () => {
  for (const value of [
    null,
    undefined,
    ["/dashboard/collectant"],
    "//example.invalid",
    "/dashboard/collectant/..",
    "/admin",
    "/dashboard/products?set=unknown",
    "/dashboard/products?product=other",
    "/dashboard/clients?next=foo",
  ])
    assert.equal(afterSetup(value), "/dashboard");
  for (const value of ["/portal", "/dashboard", "/admin", "/dashboard/invoices/abc"])
    assert.equal(afterAuth(value), value);
});

test("header links follow all public products without guessing an unknown route", () => {
  for (const product of products)
    assert.equal(marketingTarget("/products/" + product.slug), product.href);
  // The homepage sells every product, so a plain sign-up is asked what would help first.
  assert.equal(marketingTarget("/"), undefined);
  assert.equal(marketingTarget("/demo"), "/dashboard/collectant");
  assert.equal(marketingTarget("/tools"), "/dashboard/products");
  assert.equal(marketingTarget("/products"), "/dashboard/products");
  for (const route of ["/products/unknown", "/products/collectant/other", "/docs"])
    assert.equal(marketingTarget(route), undefined);
});

test("business actions resume at the selected task and compliance checks can request setup explicitly", () => {
  for (const path of setupActions) {
    assert.equal(standaloneTarget(path), undefined);
    const auth = new URL(afterAuth(path), "https://example.invalid");
    assert.equal(auth.pathname, "/onboarding");
    assert.equal(auth.searchParams.get("next"), path);
    const setup = new URL(businessSetupTarget(path), auth);
    assert.equal(setup.pathname, "/onboarding/business");
    assert.equal(afterSetup(setup.searchParams.get("next")), path);
    assert.equal(afterSetup(path + "?redirect=/admin"), "/dashboard");
  }
  const check = "/dashboard/compliance";
  assert.equal(afterAuth(check), check);
  assert.equal(businessSetupTarget(check), "/onboarding/business?next=%2Fdashboard%2Fcompliance");
  for (const invalid of [
    undefined,
    "/dashboard",
    "//example.invalid",
    "/dashboard/collectant/../invoices",
    "/dashboard/products?product=bogus",
    "/dashboard/invoices?next=https://example.invalid",
  ]) {
    assert.equal(standaloneTarget(invalid), undefined);
    assert.equal(businessSetupTarget(invalid), "/onboarding/business");
  }
});

test("a private preset link keeps its product selection with URL-encoded commas", () => {
  for (const preset of sets) {
    const path = setHref(preset);
    assert.equal(afterAuth(path.replaceAll(",", "%2C")), path);
    assert.equal(standaloneTarget(path + "&other=true"), undefined);
  }
});

test("calculator and feature calls to action agree with the sign-in destination", () => {
  for (const path of Object.keys(productPages) as (keyof typeof productPages)[]) {
    const signup = new URL(pageSignup(path), "https://example.invalid");
    const next = signup.searchParams.get("next");
    assert.equal(next, marketingTarget(path));
    assert.equal(afterSetup(next), next);
  }
  assert.equal(marketingTarget("/tools/late-payment-interest-calculator"), "/dashboard/collectant");
  assert.equal(marketingTarget("/tools/freelance-rate-calculator"), "/dashboard/negotiator");
  assert.equal(marketingTarget("/tools/gst-calculator"), "/dashboard/invoices");
});

test("starting an invoice keeps only the selected client through sign-in and setup", () => {
  const id = "70d286c8-f762-4cda-9692-19f1225633ef";
  const target = "/dashboard/invoices/new?client=" + id;
  assert.equal(invoiceForClient(id), target);
  for (const valid of [target, "/dashboard/invoices/new"]) {
    assert.equal(standaloneTarget(valid), undefined);
    const next = new URL(afterAuth(valid), "https://example.invalid").searchParams.get("next");
    assert.equal(next, valid);
    const step = new URL(businessSetupTarget(next), "https://example.invalid");
    assert.equal(afterSetup(step.searchParams.get("next")), valid);
  }
  for (const bad of [
    target + "&other=1",
    target + "#fragment",
    target + "?client=" + id,
    target.replace(id, "missing"),
    target.replace("new", "edit"),
  ]) {
    assert.equal(afterSetup(bad), "/dashboard");
    assert.equal(businessSetupTarget(bad), "/onboarding/business");
  }
});

test("opening a linked invoice from Collectant returns to that invoice after business setup", () => {
  const invoice = "/dashboard/invoices/70d286c8-f762-4cda-9692-19f1225633ef";
  for (const target of [invoice, invoice + "/edit", "/dashboard/invoices"]) {
    const step = new URL(businessSetupTarget(target), "https://example.invalid");
    assert.equal(afterSetup(step.searchParams.get("next")), target);
  }
  for (const target of [
    invoice + "?other=1",
    invoice + "/delete",
    invoice + "/edit/../",
    invoice + "#add",
  ]) {
    assert.equal(afterSetup(target), "/dashboard");
  }
});
