import fs from "node:fs/promises";
import { config } from "@/lib/config";
import { isDisconnectError } from "./errors";
import { assessMount, findMountFor, parseMountInfo } from "./mountinfo";

export type DriveStatus =
  | {
      connected: false;
      reason: "missing" | "not_mounted" | "pending_automount" | "io_error" | "timeout";
      message: string;
    }
  | {
      connected: true;
      readOnly: boolean;
      readOnlyReason?: "forced" | "mounted_read_only";
      totalBytes: number;
      freeBytes: number;
      usedBytes: number;
      fsType?: string;
    };

const CACHE_MS = 2000;
const IO_TIMEOUT_MS = 6000;

class TimeoutError extends Error {}

export function withTimeout<T>(promise: Promise<T>, ms = IO_TIMEOUT_MS): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError("timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

let cached: { at: number; value: DriveStatus } | null = null;
let inflight: Promise<DriveStatus> | null = null;

async function probe(): Promise<DriveStatus> {
  const root = config.driveRoot;
  let mountReadOnly = false;
  let fsType: string | undefined;

  try {
    const st = await withTimeout(fs.stat(root));
    if (!st.isDirectory()) {
      return { connected: false, reason: "missing", message: "The drive folder is missing." };
    }

    if (config.mountCheck === "auto") {
      let info: string | null = null;
      try {
        info = await fs.readFile("/proc/self/mountinfo", "utf8");
      } catch {
        info = null;
      }
      if (info !== null) {
        const assessment = assessMount(findMountFor(parseMountInfo(info), root));
        if (!assessment.ok) {
          return {
            connected: false,
            reason: assessment.reason,
            message:
              assessment.reason === "pending_automount"
                ? "The drive is not mounted yet."
                : "The hard drive is not mounted at the drive folder.",
          };
        }
        mountReadOnly = assessment.readOnly;
        fsType = assessment.fsType;
      }
    }

    await withTimeout(fs.readdir(root));
    const sfs = await withTimeout(fs.statfs(root));
    const totalBytes = Number(sfs.blocks) * Number(sfs.bsize);
    const freeBytes = Number(sfs.bavail) * Number(sfs.bsize);
    const forced = config.readOnly;
    return {
      connected: true,
      readOnly: forced || mountReadOnly,
      readOnlyReason: forced ? "forced" : mountReadOnly ? "mounted_read_only" : undefined,
      totalBytes,
      freeBytes,
      usedBytes: Math.max(0, totalBytes - freeBytes),
      fsType,
    };
  } catch (error) {
    if (error instanceof TimeoutError) {
      return {
        connected: false,
        reason: "timeout",
        message: "The drive is not responding.",
      };
    }
    const code = (error as { code?: string }).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return { connected: false, reason: "missing", message: "The drive folder is missing." };
    }
    if (isDisconnectError(error) || code === "EACCES") {
      return { connected: false, reason: "io_error", message: "The drive cannot be read." };
    }
    return { connected: false, reason: "io_error", message: "The drive cannot be read." };
  }
}

export async function getDriveStatus(options: { fresh?: boolean } = {}): Promise<DriveStatus> {
  const now = Date.now();
  if (!options.fresh && cached && now - cached.at < CACHE_MS) return cached.value;
  if (!inflight) {
    inflight = probe()
      .then((value) => {
        cached = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function invalidateDriveStatus(): void {
  cached = null;
}
