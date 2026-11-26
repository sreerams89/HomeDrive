import fs from "node:fs/promises";
import path from "node:path";
import { ApiError, authenticate, json, logActivity, readJson, route, str, strList } from "@/lib/http/api";
import { bodySpace } from "@/lib/http/params";
import { DriveError } from "@/lib/drive/errors";
import { deleteEntries, requireDrive } from "@/lib/drive/files";
import { canDeleteIn, resolvePath } from "@/lib/drive/paths";

export const dynamic = "force-dynamic";

/**
 * Permanent deletes need an explicit confirmation sent by the app. Folders
 * additionally need the folder's name (single folder) or the word DELETE.
 */
export const POST = route(async (request) => {
  const { user } = authenticate(request);
  const body = await readJson(request);
  const space = bodySpace(body.space);
  const paths = strList(body, "paths", 200);
  const confirm = str(body, "confirm", { optional: true, max: 300 });

  if (body.permanent !== true) {
    throw new ApiError(400, "confirmation_required", "Permanent deletion must be confirmed.");
  }
  await requireDrive({ write: true });
  if (!canDeleteIn(user, space)) {
    throw new DriveError("forbidden", "You don't have permission to delete files here.");
  }

  let hasFolder = false;
  for (const rel of paths) {
    const resolved = await resolvePath(user, space, rel);
    try {
      if ((await fs.lstat(resolved.abs)).isDirectory()) hasFolder = true;
    } catch {
      // Missing items are reported by the delete itself.
    }
  }
  if (hasFolder) {
    const single = paths.length === 1 ? path.basename(paths[0]) : null;
    if (confirm !== "DELETE" && !(single && confirm === single)) {
      throw new ApiError(400, "confirmation_required", "Type the folder name or DELETE to confirm.");
    }
  }

  const result = await deleteEntries(user, space, paths);
  const sample = result.deleted.slice(0, 3).join(", ");
  const more = result.deleted.length > 3 ? ` (+${result.deleted.length - 3} more)` : "";
  logActivity(request, "delete_files", user.username, `${space}: ${sample}${more}`);
  return json({ ok: result.failed.length === 0, ...result });
});
