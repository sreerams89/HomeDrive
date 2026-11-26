import { authenticate, route } from "@/lib/http/api";
import { spaceAndPath } from "@/lib/http/params";
import { statFile } from "@/lib/drive/files";
import { fileResponse } from "@/lib/drive/serve";
import path from "node:path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function serve(request: Request): Promise<Response> {
  const { user } = authenticate(request);
  const { space, path: rel } = spaceAndPath(request);
  const { resolved, size, mtimeMs } = await statFile(user, space, rel);
  return fileResponse({
    abs: resolved.abs,
    name: path.basename(resolved.abs),
    size,
    mtimeMs,
    request,
    forceDownload: new URL(request.url).searchParams.get("download") === "1",
  });
}

export const GET = route(serve);
export const HEAD = route(serve);
