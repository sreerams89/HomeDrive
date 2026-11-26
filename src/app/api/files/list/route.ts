import { authenticate, json, route } from "@/lib/http/api";
import { spaceAndPath } from "@/lib/http/params";
import { listDirectory } from "@/lib/drive/files";
import { canDeleteIn } from "@/lib/drive/paths";
import { getDriveStatus } from "@/lib/drive/status";

export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const { user } = authenticate(request);
  const { space, path } = spaceAndPath(request);
  const { resolved, entries } = await listDirectory(user, space, path);
  const status = await getDriveStatus();
  const readOnly = status.connected ? status.readOnly : true;
  return json({
    space,
    path: resolved.segments,
    entries,
    permissions: {
      write: !readOnly,
      delete: !readOnly && canDeleteIn(user, space),
    },
  });
});
