// Renders the MacroSnap app icons into public/icons/. Run: node scripts/generate-icons.mjs
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
const PAPER = "#262629";
const HIGHLIGHT = "#5f5230";
const PENCIL = "#cdc8bb";

/** `scale` shrinks the artwork toward the centre so maskable icons stay inside the safe zone. */
function svg(scale, border) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${PAPER}"/>
  ${border ? `<rect x="22" y="22" width="468" height="468" fill="none" stroke="${PENCIL}" stroke-width="7"/>` : ""}
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M118 362 C124 296 130 220 140 150 C172 198 214 262 254 292 C292 252 334 196 372 144 C378 214 386 296 396 360" stroke="${PENCIL}" stroke-width="42"/>
    <path d="M112 420 C190 406 270 426 400 408" stroke="${HIGHLIGHT}" stroke-width="26"/>
  </g>
</svg>`;
}

await mkdir(out, { recursive: true });
for (const [name, size, scale, border] of [
  ["icon-192.png", 192, 1, true],
  ["icon-512.png", 512, 1, true],
  ["maskable-512.png", 512, 0.72, false],
  ["apple-touch-icon.png", 180, 0.9, false],
]) {
  await sharp(Buffer.from(svg(scale, border)))
    .resize(size, size)
    .flatten({ background: PAPER })
    .png()
    .toFile(join(out, name));
  console.log(`wrote public/icons/${name} (${size}x${size})`);
}
