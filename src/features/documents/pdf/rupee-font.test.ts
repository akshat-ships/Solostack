import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = "src/features/documents/pdf/";

test("PDF templates only use fonts that fall back to the rupee sign", () => {
  const theme = readFileSync(dir + "theme.ts", "utf8");
  const families = theme.slice(theme.indexOf("export const pdfFonts"), theme.indexOf("// --- Radii"));
  const stacks = families.match(/\["(?:Helvetica|Courier)[^\]]*\]/g) ?? [];
  assert.equal(stacks.length, 5);
  for (const stack of stacks) assert.match(stack, /"Rupee(?:-Bold)?"\]$/);
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsx")))
    assert.doesNotMatch(readFileSync(dir + file, "utf8"), /["'](?:Helvetica|Courier)/, file);
});
