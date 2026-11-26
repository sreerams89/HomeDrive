import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { canDisplayInline, kindOf, mimeTypeOf } from "./mime";

export const FILE_RESPONSE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin",
};

export function contentDisposition(name: string, inline: boolean): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export function parseRange(
  header: string | null,
  size: number,
): { start: number; end: number } | "invalid" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") return "invalid";
  let start: number;
  let end: number;
  if (rawStart === "") {
    const suffix = Number(rawEnd);
    if (suffix === 0) return "invalid";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === "" ? size - 1 : Math.min(Number(rawEnd), size - 1);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return "invalid";
  }
  return { start, end };
}

export function etagFor(size: number, mtimeMs: number): string {
  return `"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"`;
}

export function fileResponse(options: {
  abs: string;
  name: string;
  size: number;
  mtimeMs: number;
  request: Request;
  forceDownload: boolean;
}): Response {
  const { abs, name, size, mtimeMs, request, forceDownload } = options;
  const kind = kindOf(name);
  const inline = !forceDownload && canDisplayInline(kind);
  const etag = etagFor(size, mtimeMs);
  const headers = new Headers({
    ...FILE_RESPONSE_HEADERS,
    "Content-Type": mimeTypeOf(name),
    "Content-Disposition": contentDisposition(name, inline),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-cache",
    ETag: etag,
    "Last-Modified": new Date(mtimeMs).toUTCString(),
  });

  const rangeHeader = request.headers.get("range");
  const range = parseRange(rangeHeader, size);

  if (!rangeHeader && request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }
  if (range === "invalid") {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }

  const isHead = request.method === "HEAD";
  if (range) {
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
    headers.set("Content-Length", String(range.end - range.start + 1));
    if (isHead) return new Response(null, { status: 206, headers });
    const stream = createReadStream(abs, {
      start: range.start,
      end: range.end,
      highWaterMark: 256 * 1024,
    });
    return new Response(Readable.toWeb(stream) as ReadableStream, { status: 206, headers });
  }

  headers.set("Content-Length", String(size));
  if (isHead || size === 0) return new Response(null, { status: 200, headers });
  const stream = createReadStream(abs, { highWaterMark: 256 * 1024 });
  return new Response(Readable.toWeb(stream) as ReadableStream, { status: 200, headers });
}
