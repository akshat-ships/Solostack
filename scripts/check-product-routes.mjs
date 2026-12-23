// Run with the local preview server. Never sign in, forward credentials or
// follow redirects. This catches a missing Next.js proxy that unit tests miss.
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:3198";
for (const path of [
  "/dashboard/collectant",
  "/dashboard/negotiator",
  "/dashboard/reviewer",
  "/dashboard/deals",
  "/dashboard/collectant?client=70d286c8-f762-4cda-9692-19f1225633ef",
  "/dashboard/clients?create=1",
  "/dashboard/projects?create=1",
  "/dashboard/meetings/new",
  "/dashboard/questionnaires/new",
  "/dashboard/time",
  "/dashboard/templates",
  "/dashboard/lead-forms",
  "/dashboard/invoices/new?client=70d286c8-f762-4cda-9692-19f1225633ef",
  "/dashboard/products?set=collectant,negotiator,reviewer",
  "/dashboard/products?product=invoices",
  "/dashboard/invoices",
  "/dashboard/invoices/recurring/new",
  "/dashboard/invoices/tds",
  "/dashboard/collections",
  "/dashboard/collections/import",
  "/dashboard/compliance",
  "/dashboard/compliance/barter",
  "/dashboard/organizations",
  "/dashboard/organizations/new",
  "/dashboard/contracts",
  "/dashboard/contracts/new",
  "/dashboard/proposals",
  "/dashboard/proposals/new",
  "/dashboard/welcome",
  "/dashboard/welcome/new",
  "/dashboard/documents",
  "/dashboard/pulse",
  "/dashboard/portal",
  "/onboarding/business?next=%2Fdashboard%2Fcompliance",
  "/onboarding/business?next=%2Fdashboard%2Finvoices",
]) {
  const res = await fetch(origin + path, { redirect: "manual" });
  assert.equal(res.status, 307, path);
  const location = new URL(res.headers.get("location"), origin);
  assert.equal(location.origin, origin);
  assert.equal(location.pathname, "/login");
  assert.equal(location.searchParams.get("next"), path);
  console.log("preserved", path);
}
for (const path of ["/", "/products/collectant", "/demo", "/deal-preview"]) {
  const res = await fetch(origin + path, { redirect: "manual" });
  assert.equal(res.status, 200, path);
  assert.equal(res.headers.get("x-pathname"), path);
  await res.body?.cancel();
  console.log("public", path);
}
for (const [path, product] of [
  ["/tools/late-payment-interest-calculator", "collectant"],
  ["/tools/freelance-rate-calculator", "negotiator"],
  ["/tools/gst-calculator", "invoices"],
  ["/features/client-management", "clients"],
  ["/features/invoicing", "invoices"],
]) {
  const res = await fetch(origin + path, { redirect: "manual" });
  assert.equal(res.status, 200, path);
  const page = await res.text();
  const entry = "/signup?next=" + encodeURIComponent("/dashboard/" + product);
  assert.ok(page.includes('href="' + entry + '"'), path + " should link to " + product);
  console.log("connected", path, product);
}

const payments = await fetch(origin + "/features/payments", { redirect: "manual" });
assert.equal(payments.status, 307);
assert.equal(new URL(payments.headers.get("location"), origin).pathname, "/products/collectant");
for (const path of ["/opengraph-image", "/twitter-image", "/api/pwa-icon/192"]) {
  const res = await fetch(origin + path, { redirect: "manual" });
  assert.equal(res.status, 200, path);
  assert.equal(res.headers.get("content-type"), "image/png", path);
  const png = Buffer.from(await res.arrayBuffer());
  const isIcon = path.includes("icon");
  assert.equal(png.readUInt32BE(16), isIcon ? 192 : 1200, path);
  assert.equal(png.readUInt32BE(20), isIcon ? 192 : 630, path);
  console.log("rendered", path);
}

// Exercise every public product, including the card attached to shared links.
const catalog = await (await fetch(origin + "/products")).text();
const slugs = new Set(Array.from(catalog.matchAll(/href="\/products\/([a-z-]+)"/g), (m) => m[1]));
assert.ok(slugs.size >= 20, "Expected all public products in the unfiltered catalog");
for (const slug of slugs) {
  const url = origin + "/products/" + slug;
  const page = await (await fetch(url, { redirect: "manual" })).text();
  assert.ok(page.includes('rel="canonical" href="' + url + '"'), slug);
  for (const tag of ['property="og:image"', 'name="twitter:image"']) {
    assert.ok(page.includes(tag + ' content="' + url + '/share"'), slug + " " + tag);
  }
  const card = await fetch(url + "/share", { redirect: "manual" });
  assert.equal(card.status, 200, slug);
  assert.equal(card.headers.get("content-type"), "image/png", slug);
  const bytes = Buffer.from(await card.arrayBuffer());
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 630);
}
console.log("verified product pages and social cards", slugs.size);

const guides = [
  "/docs",
  "/compare",
  ...["bonsai", "honeybook", "clienter", "retainer", "zoho"].map((id) => "/compare/stackivo-vs-" + id),
  ...["ai", "analytics", "client-portal", "invoicing"].map((id) => "/features/" + id),
];
for (const path of guides) {
  const response = await fetch(origin + path, { redirect: "manual" });
  assert.equal(response.status, 200, path);
  const html = await response.text();
  const page = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ");
  assert.doesNotMatch(
    page,
    /free forever|5 lifetime|pro plan|free plan|business plan|499\/mo|[0-9] messages\/month/i,
    path,
  );
  if (path === "/docs") {
    for (const anchor of ["collectant", "offers", "clients", "plans-billing", "payments"])
      assert.ok(html.includes('id="' + anchor + '"'), anchor);
    assert.match(page, /₹15,000/);
  }
  if (path.startsWith("/compare")) {
    assert.match(page, /Payment follow-up checklist/);
    assert.match(page, /₹15,000/);
    assert.equal((page.match(/Not checked/g) ?? []).length, 5, path);
  }
}
console.log("verified early access pages", guides.length);
