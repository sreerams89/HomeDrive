import { createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebStream } from "node:stream/web";
import { config } from "@/lib/config";
import type { UserRecord } from "@/lib/auth/types";
import { DriveError, isDisconnectError, toDriveError } from "./errors";
import { ensureWritableDir } from "./files";
import { numberedName, sanitizeName } from "./names";
import { uploadsDir, type Space } from "./paths";
import { invalidateDriveStatus } from "./status";

const STALE_PART_MS = 6 * 60 * 60 * 1000;
const activeParts = new Set<string>();
let lastCleanup = 0;

export async function cleanupStaleUploads(): Promise<void> {
  const now = Date.now();
  if (now - lastCleanup < 10 * 60 * 1000) return;
  lastCleanup = now;
  const dir = uploadsDir();
  try {
    for (const name of await fs.readdir(dir)) {
      const abs = path.join(dir, name);
      if (activeParts.has(abs) || !name.endsWith(".part")) continue;
      const st = await fs.stat(abs);
      if (now - st.mtimeMs > STALE_PART_MS) await fs.rm(abs, { force: true });
    }
  } catch {
    // The uploads folder may not exist yet, or the drive may be gone.
  }
}

async function reserveName(dir: string, name: string): Promise<{ finalName: string; finalPath: string }> {
  for (let n = 0; n < 1000; n++) {
    const candidate = n === 0 ? name : numberedName(name, n);
    const finalPath = path.join(dir, candidate);
    try {
      const handle = await fs.open(finalPath, "wx");
      await handle.close();
      return { finalName: candidate, finalPath };
    } catch (error) {
      if ((error as { code?: string }).code === "EEXIST") continue;
      throw toDriveError(error);
    }
  }
  throw new DriveError("exists", "Too many files with the same name.");
}

export interface UploadResult {
  name: string;
  size: number;
  renamed: boolean;
}

export async function saveUpload(options: {
  user: UserRecord;
  space: Space;
  dir: string;
  rawName: string;
  body: ReadableStream<Uint8Array> | null;
  contentLength: number | null;
  lastModified: number | null;
  signal: AbortSignal;
}): Promise<UploadResult> {
  const { user, space, dir, rawName, body, contentLength, lastModified, signal } = options;
  const parent = await ensureWritableDir(user, space, dir);
  const name = sanitizeName(rawName, { stripLeadingDots: true });
  if (!name.ok) throw new DriveError("invalid", name.message);

  if (contentLength !== null) {
    const sfs = await fs.statfs(config.driveRoot);
    const free = Number(sfs.bavail) * Number(sfs.bsize);
    if (free - contentLength < config.minFreeBytes) {
      throw new DriveError("no_space", "Not enough free space on the drive for this file.");
    }
  }

  void cleanupStaleUploads();
  await fs.mkdir(uploadsDir(), { recursive: true });
  const partPath = path.join(uploadsDir(), `${Date.now()}-${randomUUID()}.part`);
  const { finalName, finalPath } = await reserveName(parent.abs, name.name);
  activeParts.add(partPath);

  try {
    const out = createWriteStream(partPath, { flags: "wx", highWaterMark: 256 * 1024 });
    if (body) {
      await pipeline(Readable.fromWeb(body as NodeWebStream<Uint8Array>), out, { signal });
    } else {
      out.end();
      await new Promise<void>((resolve, reject) => {
        out.on("finish", resolve);
        out.on("error", reject);
      });
    }
    const written = out.bytesWritten;
    if (contentLength !== null && written !== contentLength) {
      throw new DriveError("invalid", "The upload was interrupted before it finished.");
    }
    await fs.rename(partPath, finalPath);
    if (lastModified && Number.isFinite(lastModified)) {
      const when = new Date(lastModified);
      const now = Date.now();
      if (lastModified > Date.UTC(1990, 0, 1) && lastModified < now + 24 * 3600 * 1000) {
        await fs.utimes(finalPath, when, when).catch(() => undefined);
      }
    }
    invalidateDriveStatus();
    return { name: finalName, size: written, renamed: finalName !== name.name || name.changed };
  } catch (error) {
    await fs.rm(partPath, { force: true }).catch(() => undefined);
    await fs.rm(finalPath, { force: true }).catch(() => undefined);
    if (signal.aborted) throw new DriveError("invalid", "Upload cancelled.");
    if (isDisconnectError(error)) invalidateDriveStatus();
    throw toDriveError(error);
  } finally {
    activeParts.delete(partPath);
  }
}
