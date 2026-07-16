// Generates the raster brand assets (favicons, app icons, OG image) from the
// canonical SVG sources in assets/img/. Run with: npm run icons
//
// All sources are text-free, so rendering needs no system fonts and is fully
// reproducible. The horizontal wordmark (logo-wordmark.svg) is intentionally
// left as SVG-only — it uses live text and is not rasterised here.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const img = (name) => resolve(root, "assets/img", name);

// [source svg, output png, width] — height derives from the SVG aspect ratio.
const jobs = [
  ["logo.svg", "favicon-16.png", 16],
  ["logo.svg", "favicon-32.png", 32],
  ["logo.svg", "favicon-48.png", 48],
  ["logo-maskable.svg", "apple-touch-icon.png", 180],
  ["logo.svg", "icon-192.png", 192],
  ["logo.svg", "icon-512.png", 512],
  ["logo-maskable.svg", "icon-maskable-512.png", 512],
  ["og-image.svg", "og-image.png", 1200],
];

for (const [src, out, width] of jobs) {
  const svg = readFileSync(img(src));
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    background: "rgba(0,0,0,0)",
  });
  const png = resvg.render().asPng();
  writeFileSync(img(out), png);
  console.log(`Wrote assets/img/${out} (${width}px wide)`);
}
