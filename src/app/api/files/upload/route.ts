import { ApiError, authenticate, json, route } from "@/lib/http/api";
import { spaceAndPath } from "@/lib/http/params";
import { saveUpload } from "@/lib/drive/upload";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const PUT = route(async (request) => {
  const { user } = authenticate(request);
  const { space, path } = spaceAndPath(request);
  const url = new URL(request.url);
  const name = url.searchParams.get("name");
  if (!name) throw new ApiError(400, "invalid", "Missing file name.");

  const lengthHeader = request.headers.get("content-length");
  const contentLength = lengthHeader !== null && /^\d+$/.test(lengthHeader) ? Number(lengthHeader) : null;
  const modified = Number(url.searchParams.get("lastModified"));

  const result = await saveUpload({
    user,
    space,
    dir: path,
    rawName: name,
    body: request.body,
    contentLength,
    lastModified: Number.isFinite(modified) && modified > 0 ? modified : null,
    signal: request.signal,
  });
  return json({ ok: true, ...result }, { status: 201 });
});
