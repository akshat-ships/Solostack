/**
 * White-label entitlement (Track 3). Pure.
 *
 * Deliberately NOT hasFeature(): early access unlocks every feature for
 * everyone, but white-label (no Stackivo attribution, branded portal) is
 * only for workspaces actually on Business. Free and Pro keep the
 * attribution — it's how new clients find Stackivo.
 */

import { effectivePlan } from "@/features/subscription/features";
import { getPlan } from "@/features/subscription/plans";
import type { CurrentSubscription } from "@/features/subscription/types";

export function planAllowsWhiteLabel(sub: CurrentSubscription | null): boolean {
  if (!sub) return false;
  // A lapsed trial is not a Business workspace.
  if (sub.status === "trialing" && sub.trialEndsAt && Date.parse(sub.trialEndsAt) < Date.now()) return false;
  return getPlan(effectivePlan(sub)).features["platform.remove_branding"] === true;
}

/**
 * Marks the "Powered by Stackivo" part of an email. HTML comments are
 * invisible, so an email that never passes through dispatchDelivery still
 * renders correctly.
 */
export const ATTRIBUTION_START = "<!--sv-attribution-->";
export const ATTRIBUTION_END = "<!--/sv-attribution-->";
const HTML_ATTRIBUTION = /<!--sv-attribution-->[\s\S]*?<!--\/sv-attribution-->/g;

/** Strip the Stackivo attribution from a white-label sender's email. */
export function stripEmailAttribution(html: string, text: string | undefined): { html: string; text: string | undefined } {
  return {
    html: html.replace(HTML_ATTRIBUTION, ""),
    // Plain-text emails end with "— Stackivo" when there's no signature.
    text: text?.replace(/\n\n— Stackivo\s*$/, ""),
  };
}
