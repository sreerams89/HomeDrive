import sharp from "sharp";
import { DriveError } from "./errors";
import { etagFor } from "./serve";

sharp.cache(false);
sharp.concurrency(2);

const MAX_INPUT_BYTES = 200 * 1024 * 1024;
const MAX_PARALLEL = 2;
let running = 0;
const waiting: Array<() => void> = [];

async function acquire(): Promise<void> {
  if (running < MAX_PARALLEL) {
    running++;
    return;
  }
  await new Promise<void>((resolve) => waiting.push(resolve));
}

function release(): void {
  const next = waiting.shift();
  if (next) next();
  else running--;
}

export function thumbEtag(size: number, mtimeMs: number, width: number): string {
  return `W/${etagFor(size, mtimeMs).slice(0, -1)}-t${width}"`;
}

/** Thumbnails are produced in memory and never written to disk. */
export async function makeThumbnail(abs: string, size: number, width: number): Promise<Buffer> {
  if (size > MAX_INPUT_BYTES) {
    throw new DriveError("invalid", "This image is too large for a preview.");
  }
  await acquire();
  try {
    return await sharp(abs, { failOn: "none", sequentialRead: true })
      .rotate()
      .resize({ width, height: width, fit: "cover", withoutEnlargement: true })
      .webp({ quality: 70 })
      .toBuffer();
  } catch (error) {
    if (error instanceof DriveError) throw error;
    const code = (error as { code?: string }).code;
    if (code) throw error;
    throw new DriveError("invalid", "No preview available for this image.");
  } finally {
    release();
  }
}
