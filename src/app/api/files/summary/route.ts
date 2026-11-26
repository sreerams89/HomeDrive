import { authenticate, json, readJson, route, strList } from "@/lib/http/api";
import { bodySpace } from "@/lib/http/params";
import { summarize } from "@/lib/drive/files";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const { user } = authenticate(request);
  const body = await readJson(request);
  const summary = await summarize(user, bodySpace(body.space), strList(body, "paths", 200));
  return json({ summary });
});
