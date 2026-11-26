import { authenticate, json, readJson, route, str } from "@/lib/http/api";
import { bodySpace } from "@/lib/http/params";
import { createFolder } from "@/lib/drive/files";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const { user } = authenticate(request);
  const body = await readJson(request);
  const name = await createFolder(user, bodySpace(body.space), str(body, "path", { optional: true, max: 4096 }), str(body, "name", { max: 300 }));
  return json({ ok: true, name }, { status: 201 });
});
