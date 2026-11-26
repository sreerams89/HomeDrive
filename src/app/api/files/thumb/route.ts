import path from "node:path";
import { ApiError, authenticate, route } from "@/lib/http/api";
import { spaceAndPath } from "@/lib/http/params";
import { statFile } from "@/lib/drive/files";
import { extensionOf, kindOf } from "@/lib/drive/mime";
import { makeThumbnail, thumbEtag } from "@/lib/drive/thumbs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_PREVIEW = new Set(["svg", "heic", "heif", "bmp"]);

export const GET = route(async (request) => {
  const { user } = authenticate(request);
  const { space, path: rel } = spaceAndPath(request);
  const requested = Number(new URL(request.url).searchParams.get("w"));
  const width = Number.isFinite(requested) ? Math.min(1024, Math.max(96, Math.round(requested / 32) * 32)) : 320;

  const { resolved, size, mtimeMs } = await statFile(user, space, rel);
  const name = path.basename(resolved.abs);
  if (kindOf(name) !== "image" || NO_PREVIEW.has(extensionOf(name))) {
    throw new ApiError(415, "no_preview", "No preview for this file type.");
  }
  const etag = thumbEtag(size, mtimeMs, width);
  const headers = {
    ETag: etag,
    "Cache-Control": "private, max-age=86400",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }
  const buffer = await makeThumbnail(resolved.abs, size, width);
  return new Response(new Uint8Array(buffer), {
    headers: { ...headers, "Content-Type": "image/webp", "Content-Length": String(buffer.length) },
  });
});
