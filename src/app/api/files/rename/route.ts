import { authenticate, json, readJson, route, str } from "@/lib/http/api";
import { bodySpace } from "@/lib/http/params";
import { renameEntry } from "@/lib/drive/files";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const { user } = authenticate(request);
  const body = await readJson(request);
  const name = await renameEntry(user, bodySpace(body.space), str(body, "path", { max: 4096 }), str(body, "name", { max: 300 }));
  return json({ ok: true, name });
});
