const FORBIDDEN_CHARS = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const MAX_NAME_BYTES = 200;

const HIDDEN_FILE_NAMES = new Set([
  "thumbs.db",
  "desktop.ini",
  "$recycle.bin",
  "system volume information",
  "lost+found",
  "found.000",
  "$winreagent",
  "$sysreset",
]);

export function isHiddenName(name: string): boolean {
  if (name.startsWith(".")) return true;
  return HIDDEN_FILE_NAMES.has(name.toLowerCase());
}

function truncateBytes(value: string, maxBytes: number): string {
  if (Buffer.byteLength(value) <= maxBytes) return value;
  let out = "";
  for (const ch of value) {
    if (Buffer.byteLength(out + ch) > maxBytes) break;
    out += ch;
  }
  return out;
}

function splitExtension(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || name.length - dot > 12) return { base: name, ext: "" };
  return { base: name.slice(0, dot), ext: name.slice(dot) };
}

export type NameResult =
  | { ok: true; name: string; changed: boolean }
  | { ok: false; message: string };

/** Makes a user-supplied name safe on ext4, NTFS, exFAT and FAT. */
export function sanitizeName(raw: string, options: { stripLeadingDots?: boolean } = {}): NameResult {
  const original = (raw ?? "").normalize("NFC");
  let name = original.replace(FORBIDDEN_CHARS, "_").trim();
  name = name.replace(/[. ]+$/, "");
  if (!name || name === "." || name === "..") {
    return { ok: false, message: "Please enter a name." };
  }
  if (options.stripLeadingDots) name = name.replace(/^\.+/, "").trim();
  if (!name) return { ok: false, message: "Please enter a name." };
  if (name.startsWith(".")) {
    return { ok: false, message: "Names can't start with a dot." };
  }
  if (RESERVED.test(name)) name = `_${name}`;
  const { base, ext } = splitExtension(name);
  const room = Math.max(8, MAX_NAME_BYTES - Buffer.byteLength(ext));
  name = truncateBytes(base, room).replace(/[. ]+$/, "") + ext;
  if (!name) return { ok: false, message: "Please enter a name." };
  return { ok: true, name, changed: name !== original.trim() };
}

export function numberedName(name: string, n: number): string {
  const { base, ext } = splitExtension(name);
  return `${base} (${n})${ext}`;
}
