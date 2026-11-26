import mime from "mime-types";

export type FileKind = "image" | "video" | "audio" | "pdf" | "text" | "other";

const IMAGE_EXT = new Set([
  "jpg", "jpeg", "png", "gif", "webp", "avif", "heic", "heif", "bmp", "tif", "tiff", "svg",
]);
const VIDEO_EXT = new Set([
  "mp4", "m4v", "mov", "webm", "mkv", "avi", "3gp", "3g2", "mpg", "mpeg", "ogv", "ts", "mts",
]);
const AUDIO_EXT = new Set(["mp3", "m4a", "aac", "wav", "flac", "ogg", "oga", "opus", "amr"]);

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

export function kindOf(name: string): FileKind {
  const ext = extensionOf(name);
  if (IMAGE_EXT.has(ext)) return "image";
  if (VIDEO_EXT.has(ext)) return "video";
  if (AUDIO_EXT.has(ext)) return "audio";
  if (ext === "pdf") return "pdf";
  if (["txt", "md", "csv", "log", "json"].includes(ext)) return "text";
  return "other";
}

export function mimeTypeOf(name: string): string {
  const ext = extensionOf(name);
  if (ext === "heic" || ext === "heif") return "image/heic";
  if (ext === "mkv") return "video/x-matroska";
  if (ext === "ts" || ext === "mts") return "video/mp2t";
  return mime.lookup(name) || "application/octet-stream";
}

export function canDisplayInline(kind: FileKind): boolean {
  return kind === "image" || kind === "video" || kind === "audio";
}
