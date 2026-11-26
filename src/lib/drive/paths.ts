import fs from "node:fs/promises";
import path from "node:path";
import { config, HIDDEN_DIR } from "@/lib/config";
import type { UserRecord } from "@/lib/auth/types";
import { DriveError, toDriveError } from "./errors";
import { isHiddenName } from "./names";

export type Space = "shared" | "private";

export function parseSpace(value: unknown): Space {
  if (value === "shared" || value === "private") return value;
  throw new DriveError("invalid", "Unknown location.");
}

export function splitRelPath(rel: string): string[] {
  const segments: string[] = [];
  for (const part of (rel ?? "").split("/")) {
    if (part === "") continue;
    if (part === "." || part === ".." || part.includes("\u0000")) {
      throw new DriveError("forbidden", "That path is not allowed.");
    }
    if (isHiddenName(part)) {
      throw new DriveError("not_found", "That file or folder doesn't exist.");
    }
    segments.push(part);
  }
  return segments;
}

export function uploadsDir(): string {
  return path.join(config.driveRoot, HIDDEN_DIR, "uploading");
}

export function privateBase(username: string): string {
  return path.join(config.driveRoot, HIDDEN_DIR, "private", username);
}

export function spaceBase(user: UserRecord, space: Space): string {
  return space === "shared" ? config.driveRoot : privateBase(user.username);
}

export function canAccessSpace(user: UserRecord, space: Space): boolean {
  if (space === "private") return true;
  return user.role === "admin" || user.sharedAccess;
}

export function canDeleteIn(user: UserRecord, space: Space): boolean {
  if (space === "private") return true;
  return user.role === "admin" || user.canDelete;
}

export interface Resolved {
  space: Space;
  base: string;
  abs: string;
  segments: string[];
  isRoot: boolean;
}

function inside(parent: string, child: string): boolean {
  return child === parent || child.startsWith(parent + path.sep);
}

async function realpathOrParent(target: string): Promise<string> {
  try {
    return await fs.realpath(target);
  } catch (error) {
    if ((error as { code?: string }).code !== "ENOENT") throw error;
    const parent = await realpathOrParent(path.dirname(target));
    return path.join(parent, path.basename(target));
  }
}

/**
 * Resolves a user-supplied relative path inside a space. Refuses anything that
 * would leave the space (dot segments, hidden names, symlinks pointing out).
 */
export async function resolvePath(
  user: UserRecord,
  space: Space,
  rel: string,
): Promise<Resolved> {
  if (!canAccessSpace(user, space)) {
    throw new DriveError("forbidden", "You don't have access to the shared drive.");
  }
  const segments = splitRelPath(rel);
  const base = spaceBase(user, space);
  const abs = path.join(base, ...segments);
  try {
    const baseReal =
      space === "private" ? await realpathOrParent(base) : await fs.realpath(base);
    const targetReal = await realpathOrParent(abs);
    if (!inside(baseReal, targetReal)) {
      throw new DriveError("forbidden", "That path is not allowed.");
    }
  } catch (error) {
    throw toDriveError(error);
  }
  return { space, base, abs, segments, isRoot: segments.length === 0 };
}

export function assertNotRoot(resolved: Resolved): void {
  if (resolved.isRoot) {
    throw new DriveError("forbidden", "The top-level folder can't be changed.");
  }
}
