/**
 * India compliance rules (Track 1.1).
 *
 * Pure, dated, cited rules. No database or network access, so they can be
 * unit-tested and reviewed in one place. When a rule changes, ADD a new dated
 * entry instead of editing the old one: invoices issued under the old rule
 * must keep computing the old way.
 *
 * Shipped without a CA review: anything marked `disputed`, and every
 * computed amount (`isEstimate` / `isGuide`), must be shown to users as a
 * guide with a "confirm with your CA" note.
 */
export * from "./dates";
export * from "./sources";
export * from "./tds";
export * from "./msme";
export * from "./gst-documents";
export * from "./gst-returns";
