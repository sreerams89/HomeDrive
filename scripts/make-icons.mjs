import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const svg = fs.readFileSync(path.join(root, "icon.svg"));

const targets = [
  ["icon-192.png", 192, 0],
  ["icon-512.png", 512, 0],
  ["apple-touch-icon.png", 180, 0],
  ["icon-maskable-512.png", 512, 0.14],
];

for (const [file, size, padding] of targets) {
  const inner = Math.round(size * (1 - padding * 2));
  const art = await sharp(svg, { density: 384 }).resize(inner, inner).png().toBuffer();
  const out = padding
    ? sharp({ create: { width: size, height: size, channels: 4, background: "#3b6cf0" } }).composite([
        { input: art, top: Math.round((size - inner) / 2), left: Math.round((size - inner) / 2) },
      ])
    : sharp(art);
  await out.png().toFile(path.join(root, file));
}
console.log("icons written");
