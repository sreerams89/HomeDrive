// Creates ./dev-drive with sample folders, photos and videos for local development.
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] ?? "dev-drive");
fs.mkdirSync(root, { recursive: true });

const palette = ["#4f8cff", "#ff7a59", "#2dd4a3", "#a78bfa", "#f6b73c", "#ef5da8", "#38bdf8", "#84cc16"];

async function photo(file, label, i, w = 1600, h = 1067) {
  const color = palette[i % palette.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#101827"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${w * 0.72}" cy="${h * 0.3}" r="${h * 0.12}" fill="#fff" fill-opacity=".85"/>
    <path d="M0 ${h} L${w * 0.3} ${h * 0.55} L${w * 0.55} ${h * 0.8} L${w * 0.8} ${h * 0.5} L${w} ${h * 0.75} L${w} ${h} Z" fill="#000" fill-opacity=".35"/>
    <text x="48" y="${h - 56}" font-family="sans-serif" font-size="64" fill="#fff">${label}</text></svg>`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toFile(file);
  const when = new Date(Date.UTC(2024, i % 12, 1 + (i % 27), 10, 0, 0));
  fs.utimesSync(file, when, when);
}

const photos = ["Beach sunrise", "Old fort", "Street food", "Sunset ride", "Hill station", "Family dinner"];
for (let i = 0; i < photos.length; i++) {
  await photo(path.join(root, "Trips", "Goa 2024", `IMG_${2001 + i}.jpg`), photos[i], i);
}
await photo(path.join(root, "Trips", "Goa 2024", "100% Fun & more.jpg"), "Odd file name", 3);
for (let i = 0; i < 8; i++) await photo(path.join(root, "Family", "Diwali", `DSC_${300 + i}.jpg`), `Diwali ${i + 1}`, i + 2);
for (let i = 0; i < 150; i++) await photo(path.join(root, "Camera Roll", `PXL_${20240000 + i}.jpg`), `Roll ${i + 1}`, i, 640, 480);

fs.mkdirSync(path.join(root, "Documents"), { recursive: true });
fs.writeFileSync(path.join(root, "Documents", "Insurance policy.txt"), "Policy number 12345\n");
fs.writeFileSync(path.join(root, "Documents", "résumé 2025.txt"), "Experience…\n");
fs.writeFileSync(path.join(root, "Documents", "notes.md"), "# Notes\n");
fs.mkdirSync(path.join(root, "Empty folder"), { recursive: true });
fs.mkdirSync(path.join(root, "$RECYCLE.BIN"), { recursive: true });
fs.mkdirSync(path.join(root, "System Volume Information"), { recursive: true });

try {
  fs.mkdirSync(path.join(root, "Videos"), { recursive: true });
  const out = path.join(root, "Videos", "Birthday clip.mp4");
  if (!fs.existsSync(out)) {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=24", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "6", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-c:a", "aac", "-shortest", "-movflags", "+faststart", out]);
  }
  fs.copyFileSync(out, path.join(root, "Trips", "Goa 2024", "VID_0001.mp4"));
} catch {
  console.warn("ffmpeg not available; skipping sample videos");
}
console.log(`Sample drive ready at ${root}`);
