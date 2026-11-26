import fs from "node:fs/promises";
import path from "node:path";
import type { UserRecord } from "@/lib/auth/types";
import { DriveError, notConnected, toDriveError } from "./errors";
import { isHiddenName, sanitizeName } from "./names";
import { kindOf, type FileKind } from "./mime";
import {
  assertNotRoot,
  canDeleteIn,
  resolvePath,
  type Resolved,
  type Space,
} from "./paths";
import { getDriveStatus, invalidateDriveStatus, type DriveStatus } from "./status";

export interface Entry {
  name: string;
  type: "dir" | "file";
  size: number;
  mtimeMs: number;
  kind: FileKind;
}

type ConnectedStatus = Extract<DriveStatus, { connected: true }>;

export async function requireDrive(options: { write?: boolean } = {}): Promise<ConnectedStatus> {
  const status = await getDriveStatus();
  if (!status.connected) throw notConnected();
  if (options.write && status.readOnly) {
    throw new DriveError(
      "read_only",
      status.readOnlyReason === "forced"
        ? "HomeDrive is in read-only mode, so changes are disabled."
        : "The drive is mounted read-only, so changes are disabled.",
    );
  }
  return status;
}

async function mapConcurrent<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function listDirectory(
  user: UserRecord,
  space: Space,
  rel: string,
): Promise<{ resolved: Resolved; entries: Entry[] }> {
  await requireDrive();
  const resolved = await resolvePath(user, space, rel);
  let dirents;
  try {
    dirents = await fs.readdir(resolved.abs, { withFileTypes: true });
  } catch (error) {
    if (
      (error as { code?: string }).code === "ENOENT" &&
      space === "private" &&
      resolved.isRoot
    ) {
      return { resolved, entries: [] };
    }
    throw toDriveError(error);
  }
  const visible = dirents.filter(
    (d) => !isHiddenName(d.name) && !d.isSymbolicLink() && (d.isDirectory() || d.isFile()),
  );
  const entries = await mapConcurrent(visible, 48, async (d): Promise<Entry | null> => {
    try {
      const st = await fs.stat(path.join(resolved.abs, d.name));
      return {
        name: d.name,
        type: d.isDirectory() ? "dir" : "file",
        size: d.isDirectory() ? 0 : st.size,
        mtimeMs: st.mtimeMs,
        kind: d.isDirectory() ? "other" : kindOf(d.name),
      };
    } catch {
      return null;
    }
  });
  const clean = entries.filter((e): e is Entry => e !== null);
  clean.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  });
  return { resolved, entries: clean };
}

async function ensureDirectory(resolved: Resolved): Promise<void> {
  try {
    const st = await fs.stat(resolved.abs);
    if (!st.isDirectory()) throw new DriveError("invalid", "That is not a folder.");
  } catch (error) {
    if (
      (error as { code?: string }).code === "ENOENT" &&
      resolved.space === "private" &&
      resolved.isRoot
    ) {
      await fs.mkdir(resolved.abs, { recursive: true });
      return;
    }
    throw toDriveError(error);
  }
}

export async function ensureWritableDir(
  user: UserRecord,
  space: Space,
  rel: string,
): Promise<Resolved> {
  await requireDrive({ write: true });
  const resolved = await resolvePath(user, space, rel);
  await ensureDirectory(resolved);
  return resolved;
}

export async function createFolder(
  user: UserRecord,
  space: Space,
  rel: string,
  rawName: string,
): Promise<string> {
  const parent = await ensureWritableDir(user, space, rel);
  const name = sanitizeName(rawName);
  if (!name.ok) throw new DriveError("invalid", name.message);
  try {
    await fs.mkdir(path.join(parent.abs, name.name));
  } catch (error) {
    throw toDriveError(error);
  }
  return name.name;
}

export async function renameEntry(
  user: UserRecord,
  space: Space,
  rel: string,
  rawName: string,
): Promise<string> {
  await requireDrive({ write: true });
  const resolved = await resolvePath(user, space, rel);
  assertNotRoot(resolved);
  const name = sanitizeName(rawName);
  if (!name.ok) throw new DriveError("invalid", name.message);
  const target = path.join(path.dirname(resolved.abs), name.name);
  try {
    await fs.lstat(resolved.abs);
    if (target !== resolved.abs) {
      const sameFileDifferentCase = target.toLowerCase() === resolved.abs.toLowerCase();
      if (!sameFileDifferentCase) {
        try {
          await fs.lstat(target);
          throw new DriveError("exists", "An item with that name already exists.");
        } catch (error) {
          if ((error as { code?: string }).code !== "ENOENT") throw error;
        }
      }
      await fs.rename(resolved.abs, target);
    }
  } catch (error) {
    throw toDriveError(error);
  }
  return name.name;
}

export interface TreeSummary {
  files: number;
  folders: number;
  bytes: number;
  complete: boolean;
}

export async function summarize(
  user: UserRecord,
  space: Space,
  paths: string[],
): Promise<TreeSummary> {
  await requireDrive();
  const summary: TreeSummary = { files: 0, folders: 0, bytes: 0, complete: true };
  const deadline = Date.now() + 8000;
  let visited = 0;

  async function walk(abs: string): Promise<void> {
    if (!summary.complete) return;
    if (Date.now() > deadline || visited > 200_000) {
      summary.complete = false;
      return;
    }
    const st = await fs.lstat(abs);
    visited++;
    if (st.isDirectory()) {
      summary.folders++;
      const children = await fs.readdir(abs);
      for (const child of children) {
        await walk(path.join(abs, child));
        if (!summary.complete) return;
      }
    } else {
      summary.files++;
      summary.bytes += st.size;
    }
  }

  for (const rel of paths) {
    const resolved = await resolvePath(user, space, rel);
    assertNotRoot(resolved);
    try {
      await walk(resolved.abs);
    } catch (error) {
      throw toDriveError(error);
    }
  }
  return summary;
}

export interface DeleteResult {
  deleted: string[];
  failed: { path: string; message: string }[];
}

export async function deleteEntries(
  user: UserRecord,
  space: Space,
  paths: string[],
): Promise<DeleteResult> {
  await requireDrive({ write: true });
  if (!canDeleteIn(user, space)) {
    throw new DriveError("forbidden", "You don't have permission to delete files here.");
  }
  const result: DeleteResult = { deleted: [], failed: [] };
  for (const rel of paths) {
    const resolved = await resolvePath(user, space, rel);
    assertNotRoot(resolved);
    try {
      await fs.rm(resolved.abs, { recursive: true, force: false });
      result.deleted.push(rel);
    } catch (error) {
      const mapped = toDriveError(error);
      if (mapped instanceof DriveError && mapped.code === "not_connected") throw mapped;
      result.failed.push({
        path: rel,
        message: mapped instanceof Error ? mapped.message : "Could not delete.",
      });
    }
  }
  invalidateDriveStatus();
  return result;
}

export async function statFile(
  user: UserRecord,
  space: Space,
  rel: string,
): Promise<{ resolved: Resolved; size: number; mtimeMs: number }> {
  await requireDrive();
  const resolved = await resolvePath(user, space, rel);
  assertNotRoot(resolved);
  try {
    const st = await fs.stat(resolved.abs);
    if (!st.isFile()) throw new DriveError("invalid", "That is a folder, not a file.");
    return { resolved, size: st.size, mtimeMs: st.mtimeMs };
  } catch (error) {
    throw toDriveError(error);
  }
}
