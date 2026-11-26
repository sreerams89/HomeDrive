import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFolder, deleteEntries, listDirectory, renameEntry, summarize } from "@/lib/drive/files";
import { saveUpload } from "@/lib/drive/upload";
import { parseRange } from "@/lib/drive/serve";
import { getDriveStatus, invalidateDriveStatus } from "@/lib/drive/status";
import { fakeUser, makeEnv } from "./helpers";

let env: ReturnType<typeof makeEnv>;
beforeEach(() => {
  env = makeEnv();
});
afterEach(() => env.cleanup());

const admin = () => fakeUser();

function webStream(data: Buffer, chunk = 4096): ReadableStream<Uint8Array> {
  return Readable.toWeb(Readable.from((function* () {
    for (let i = 0; i < data.length; i += chunk) yield data.subarray(i, i + chunk);
  })())) as ReadableStream<Uint8Array>;
}

describe("browsing existing content", () => {
  it("lists folders first and hides clutter and symlinks", async () => {
    fs.mkdirSync(path.join(env.drive, "Photos"));
    fs.mkdirSync(path.join(env.drive, "$RECYCLE.BIN"));
    fs.mkdirSync(path.join(env.drive, ".homedrive"));
    fs.writeFileSync(path.join(env.drive, "b.txt"), "hello");
    fs.writeFileSync(path.join(env.drive, "a10.jpg"), "x");
    fs.writeFileSync(path.join(env.drive, "a2.jpg"), "x");
    fs.symlinkSync("/etc", path.join(env.drive, "link"));
    const { entries } = await listDirectory(admin(), "shared", "");
    expect(entries.map((e) => e.name)).toEqual(["Photos", "a2.jpg", "a10.jpg", "b.txt"]);
    expect(entries[0].type).toBe("dir");
    expect(entries[3].size).toBe(5);
  });
});

describe("drive status", () => {
  it("reports disconnected when the folder is missing", async () => {
    fs.rmSync(env.drive, { recursive: true });
    invalidateDriveStatus();
    const status = await getDriveStatus({ fresh: true });
    expect(status.connected).toBe(false);
    await expect(listDirectory(admin(), "shared", "")).rejects.toMatchObject({ code: "not_connected" });
  });
  it("recovers when the folder returns", async () => {
    fs.rmSync(env.drive, { recursive: true });
    expect((await getDriveStatus({ fresh: true })).connected).toBe(false);
    fs.mkdirSync(env.drive);
    expect((await getDriveStatus({ fresh: true })).connected).toBe(true);
  });
  it("forces read-only mode", async () => {
    process.env.HOMEDRIVE_READONLY = "true";
    try {
      await expect(createFolder(admin(), "shared", "", "x")).rejects.toMatchObject({ code: "read_only" });
    } finally {
      delete process.env.HOMEDRIVE_READONLY;
    }
  });
});

describe("folders, rename, delete", () => {
  it("creates, renames and refuses duplicates", async () => {
    await createFolder(admin(), "shared", "", "Trips");
    await createFolder(admin(), "shared", "Trips", "Goa");
    await expect(createFolder(admin(), "shared", "", "Trips")).rejects.toMatchObject({ code: "exists" });
    expect(await renameEntry(admin(), "shared", "Trips/Goa", "Goa 2026")).toBe("Goa 2026");
    expect(fs.existsSync(path.join(env.drive, "Trips", "Goa 2026"))).toBe(true);
    await createFolder(admin(), "shared", "Trips", "Other");
    await expect(renameEntry(admin(), "shared", "Trips/Other", "Goa 2026")).rejects.toMatchObject({ code: "exists" });
  });

  it("summarises and permanently deletes a folder tree", async () => {
    fs.mkdirSync(path.join(env.drive, "Old/deep"), { recursive: true });
    fs.writeFileSync(path.join(env.drive, "Old/a.bin"), Buffer.alloc(1000));
    fs.writeFileSync(path.join(env.drive, "Old/deep/b.bin"), Buffer.alloc(500));
    const summary = await summarize(admin(), "shared", ["Old"]);
    expect(summary).toEqual({ files: 2, folders: 2, bytes: 1500, complete: true });
    const result = await deleteEntries(admin(), "shared", ["Old"]);
    expect(result.deleted).toEqual(["Old"]);
    expect(fs.existsSync(path.join(env.drive, "Old"))).toBe(false);
    expect(fs.existsSync(path.join(env.drive, ".homedrive", "trash"))).toBe(false);
  });

  it("blocks deletes for members without permission, but not in their private folder", async () => {
    fs.writeFileSync(path.join(env.drive, "keep.txt"), "x");
    const member = fakeUser({ role: "member", canDelete: false, username: "mom" });
    await expect(deleteEntries(member, "shared", ["keep.txt"])).rejects.toMatchObject({ code: "forbidden" });
    expect(fs.existsSync(path.join(env.drive, "keep.txt"))).toBe(true);
    await saveUpload({ user: member, space: "private", dir: "", rawName: "mine.txt", body: webStream(Buffer.from("hi")), contentLength: 2, lastModified: null, signal: new AbortController().signal });
    expect((await deleteEntries(member, "private", ["mine.txt"])).deleted).toEqual(["mine.txt"]);
  });

  it("refuses to delete the top-level folder", async () => {
    await expect(deleteEntries(admin(), "shared", [""])).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("uploads", () => {
  it("streams to the drive, never overwrites, and keeps the phone's timestamp", async () => {
    const data = Buffer.alloc(300_000, 7);
    const t = Date.UTC(2023, 5, 1);
    const opts = { user: admin(), space: "shared" as const, dir: "", rawName: "clip.mp4", contentLength: data.length, lastModified: t, signal: new AbortController().signal };
    const first = await saveUpload({ ...opts, body: webStream(data) });
    const second = await saveUpload({ ...opts, body: webStream(data) });
    expect(first.name).toBe("clip.mp4");
    expect(second.name).toBe("clip (1).mp4");
    expect(fs.readFileSync(path.join(env.drive, "clip.mp4")).equals(data)).toBe(true);
    expect(Math.abs(fs.statSync(path.join(env.drive, "clip.mp4")).mtimeMs - t)).toBeLessThan(2000);
    expect(fs.readdirSync(path.join(env.drive, ".homedrive", "uploading"))).toEqual([]);
  });

  it("cleans up when the upload is cut short", async () => {
    const data = Buffer.alloc(10_000, 1);
    await expect(
      saveUpload({ user: admin(), space: "shared", dir: "", rawName: "cut.bin", contentLength: 20_000, lastModified: null, body: webStream(data), signal: new AbortController().signal }),
    ).rejects.toBeTruthy();
    expect(fs.existsSync(path.join(env.drive, "cut.bin"))).toBe(false);
    expect(fs.readdirSync(path.join(env.drive, ".homedrive", "uploading"))).toEqual([]);
  });

  it("sanitises hostile file names", async () => {
    const r = await saveUpload({ user: admin(), space: "shared", dir: "", rawName: "../../etc/pass:wd.txt", contentLength: 1, lastModified: null, body: webStream(Buffer.from("x")), signal: new AbortController().signal });
    expect(r.name).toBe("_.._etc_pass_wd.txt");
    expect(fs.readdirSync(env.drive).filter((n) => !n.startsWith("."))).toHaveLength(1);
  });

  it("refuses uploads while the drive is unplugged", async () => {
    fs.rmSync(env.drive, { recursive: true });
    invalidateDriveStatus();
    await expect(
      saveUpload({ user: admin(), space: "shared", dir: "", rawName: "a.txt", contentLength: 1, lastModified: null, body: webStream(Buffer.from("x")), signal: new AbortController().signal }),
    ).rejects.toMatchObject({ code: "not_connected" });
    expect(fs.existsSync(env.drive)).toBe(false);
  });
});

describe("range parsing", () => {
  it("handles open, closed and suffix ranges", () => {
    expect(parseRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=900-", 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange("bytes=-100", 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange("bytes=0-5000", 1000)).toEqual({ start: 0, end: 999 });
    expect(parseRange("bytes=1000-", 1000)).toBe("invalid");
    expect(parseRange("bytes=5-2", 1000)).toBe("invalid");
    expect(parseRange(null, 1000)).toBeNull();
  });
});
