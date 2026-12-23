import webpack from "webpack";
import postcss from "postcss";
import tailwind from "tailwindcss";
import loadConfig from "tailwindcss/loadConfig.js";
import { readFile, writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";

const temp = await mkdtemp(join(tmpdir(), "stackivo-preview-"));
const read = (path) => readFile(path, "utf8");
try {
  const config = loadConfig(resolve("tailwind.config.ts"));
  config.content = [
    "./src/app/deal-preview/*.{ts,tsx}",
    "./src/features/products/*.{ts,tsx}",
    "./src/features/deals/*.{ts,tsx}",
    "./src/features/crew/*.{ts,tsx}",
    "./src/components/ui/button.tsx",
  ];
  const base = (await read("src/app/globals.css")).replace(/^@import .*$/gm, "");
  const { css } = await postcss([tailwind(config)]).process(base, { from: undefined });
  const fonts = [
    ["@fontsource-variable", "plus-jakarta-sans", "Plus Jakarta Sans Variable", "wght", "200 800"],
    ["@fontsource-variable", "instrument-sans", "Instrument Sans Variable", "wght", "400 700"],
    ["@fontsource", "ibm-plex-mono", "IBM Plex Mono", "400", "400"],
    ["@fontsource", "ibm-plex-mono", "IBM Plex Mono", "500", "500"],
  ];
  const styles = await Promise.all(
    fonts.map(async ([prefix, name, family, variant, weight]) => {
      const dir = "node_modules/" + prefix + "/" + name;
      const bytes = await readFile(dir + "/files/" + name + "-latin-" + variant + "-normal.woff2");
      const license = await read(dir + "/LICENSE");
      return (
        "/* " +
        license.replaceAll("*/", "* /") +
        " */\n@font-face{font-family:'" +
        family +
        "';font-style:normal;font-weight:" +
        weight +
        ";src:url(data:font/woff2;base64," +
        bytes.toString("base64") +
        ") format('woff2')}"
      );
    }),
  );
  const stats = await new Promise((done, fail) =>
    webpack(
      {
        entry: resolve("scripts/deals-offline-entry.tsx"),
        mode: "production",
        devtool: false,
        output: { path: temp, filename: "demo.js" },
        resolve: {
          extensions: [".tsx", ".ts", ".js", ".mjs"],
          alias: { "@": resolve("src"), zod$: resolve("node_modules/zod/v3") },
        },
        module: {
          rules: [
            {
              test: /\.tsx?$/,
              exclude: /node_modules/,
              loader: resolve("scripts/deals-typescript.mjs"),
            },
          ],
        },
      },
      (err, stats) => (err ? fail(err) : done(stats)),
    ),
  );
  if (stats.hasErrors()) throw Error(stats.toString({ all: false, errors: true }));
  let js = await read(join(temp, "demo.js"));
  // The sample is one file with no network access, so its art is embedded.
  for (const path of new Set(js.match(/\/crew\/[a-z-]+\.webp/g))) {
    const art = await readFile("public" + path);
    js = js.replaceAll(path, "data:image/webp;base64," + art.toString("base64"));
  }
  const license = await read(join(temp, "demo.js.LICENSE.txt")).catch(() => "");
  const out = resolve("out/Stackivo_Deals.html");
  await mkdir("out", { recursive: true });
  const content = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"><title>Stackivo · Deals sample</title><style>${styles.join("\n")}${css}</style></head><body><div id="stackivo"></div><noscript>Open this sample in a browser with JavaScript enabled.</noscript><script>${js.replace(/<\/script/gi, "<\\/script")}</script><!--${license.replaceAll("--", "- -")}--></body></html>`;
  await writeFile(out, content);
  console.log("Created", out, Math.round(Buffer.byteLength(content) / 1024), "KiB");
} finally {
  await rm(temp, { recursive: true, force: true });
}
