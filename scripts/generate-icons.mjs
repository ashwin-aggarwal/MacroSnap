// Renders the MacroSnap app icons (an egg that is also a camera). Run: npm run icons
// After changing the artwork, raise the ?v= number in public/manifest.webmanifest: Chrome only updates installed apps when the icon address changes.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "icons");
const SKY = "#8ec5e2";
const RED = "#b8443b";
const INK = "#3b3b40";
const WHITE = "#fffdf7";
const YOLK = "#f2ac33";

/**
 * `scale` sizes the artwork around the centre, so maskable icons stay inside the safe zone.
 * `radius` rounds the background; phones that cut their own shape get a full square.
 * `small` drops the fine lines and thickens the rest, for browser tabs.
 */
function svg({ scale = 1, radius = 0, small = false }) {
  const line = `stroke="${INK}" stroke-width="${small ? 5 : 3.2}" stroke-linejoin="round" stroke-linecap="round"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${radius}" fill="${SKY}"/>
  <g transform="translate(50 50) scale(${scale}) translate(-50 -51)">
    <path d="M38 29L42 20H58L62 29Z" fill="${INK}" ${line}/>
    <path d="M26 29C38 24 62 25 74 29C86 32 89 42 86 53C84 62 90 70 80 77C69 84 58 78 48 80C36 83 22 84 15 75C9 67 15 60 13 51C11 41 15 32 26 29Z" fill="${WHITE}" ${line}/>
    <circle cx="50" cy="54" r="${small ? 17 : 18}" fill="${YOLK}" ${line}/>
    ${small ? "" : `<circle cx="50" cy="54" r="10.5" fill="none" stroke="#c97f14" stroke-width="2.6"/>
    <path d="M37.5 51.5Q39.5 43.5 47 41.5" fill="none" stroke="#fff3cf" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="76" cy="40" r="3" fill="${RED}"/>`}
  </g>
</svg>`;
}

const png = (options, size) => sharp(Buffer.from(svg(options))).resize(size, size).png().toBuffer();

/** An .ico file is a short index followed by ordinary PNGs. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

await mkdir(out, { recursive: true });
for (const [name, size, options] of [
  ["icon-192.png", 192, { radius: 22 }],
  ["icon-512.png", 512, { radius: 22 }],
  ["maskable-512.png", 512, { scale: 0.84 }],
  ["apple-touch-icon.png", 180, {}],
]) {
  await writeFile(join(out, name), await png(options, size));
  console.log(`wrote public/icons/${name} (${size}x${size})`);
}

const tab = { scale: 1.16, radius: 20, small: true };
const sizes = await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(tab, size) })));
await writeFile(join(root, "src", "app", "favicon.ico"), ico(sizes));
console.log("wrote src/app/favicon.ico (16, 32, 48)");
