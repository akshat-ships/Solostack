import type * as React from "react";
import { DEFAULT_DOCUMENT_BRAND } from "@/config/brand-colors";

type Rgb = [number, number, number];

function parse(hex: string | null | undefined): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function toHsl([r, g, b]: Rgb): [number, number, number] {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const min = Math.min(x, y, z);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h * 60, s * 100, l * 100];
}

function fromHsl(h: number, s: number, l: number): Rgb {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/** Contrast between two luminances. */
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * The freelancer's colour, moved only as far as it must be for white text on it
 * (and for it to work as text on white) to stay readable. A pale yellow brand
 * would otherwise give clients a Pay button they can't read.
 */
export function readableBrand(hex: string | null | undefined): {
  h: number;
  s: number;
  light: number;
  dark: number;
} {
  const [h, s, l] = toHsl(parse(hex) ?? parse(DEFAULT_DOCUMENT_BRAND)!);
  let light = l;
  while (light > 0 && contrast(1, luminance(fromHsl(h, s, light))) < 4.6) light -= 1;
  // On the portal's dark surfaces the same colour has to go the other way.
  let dark = Math.max(l, 50);
  while (dark < 100 && contrast(luminance(fromHsl(h, s, dark)), 0.02) < 5) dark += 1;
  return { h: Math.round(h), s: Math.round(s), light: Math.floor(light), dark: Math.ceil(dark) };
}

/** Inline variables for an element that also has the `client-theme` class. */
export function clientThemeVars(hex: string | null | undefined): React.CSSProperties {
  const { h, s, light, dark } = readableBrand(hex);
  return {
    "--client-h": String(h),
    // A grey brand must not turn the page pink: hue 0 with no saturation stays neutral.
    "--client-k": String(Math.min(s, 60) / 60),
    "--client-primary": `${h} ${s}% ${light}%`,
    "--client-primary-dark": `${h} ${s}% ${dark}%`,
  } as React.CSSProperties;
}
