import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolvePath, splitRelPath } from "@/lib/drive/paths";
import { fakeUser, makeEnv } from "./helpers";

let env: ReturnType<typeof makeEnv>;
beforeEach(() => {
  env = makeEnv();
});
afterEach(() => env.cleanup());

describe("path safety", () => {
  it("rejects traversal and hidden segments", () => {
    expect(() => splitRelPath("a/../b")).toThrow();
    expect(() => splitRelPath("..")).toThrow();
    expect(() => splitRelPath(".homedrive/private")).toThrow();
    expect(() => splitRelPath("a/\u0000/b")).toThrow();
    expect(splitRelPath("/a//b/")).toEqual(["a", "b"]);
  });

  it("resolves inside the drive root", async () => {
    fs.mkdirSync(path.join(env.drive, "Trips"));
    const r = await resolvePath(fakeUser(), "shared", "Trips/Goa");
    expect(r.abs).toBe(path.join(env.drive, "Trips", "Goa"));
  });

  it("blocks symlinks that point outside the drive", async () => {
    const outside = path.join(env.base, "outside");
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, "secret.txt"), "x");
    fs.symlinkSync(outside, path.join(env.drive, "escape"));
    await expect(resolvePath(fakeUser(), "shared", "escape/secret.txt")).rejects.toMatchObject({ code: "forbidden" });
    await expect(resolvePath(fakeUser(), "shared", "escape")).rejects.toMatchObject({ code: "forbidden" });
  });

  it("keeps each user's private folder separate", async () => {
    const a = await resolvePath(fakeUser({ username: "alice" }), "private", "x");
    const b = await resolvePath(fakeUser({ username: "bob" }), "private", "x");
    expect(a.abs).not.toBe(b.abs);
    expect(a.abs).toContain(path.join(".homedrive", "private", "alice"));
  });

  it("denies the shared drive to members without access", async () => {
    const member = fakeUser({ role: "member", sharedAccess: false });
    await expect(resolvePath(member, "shared", "")).rejects.toMatchObject({ code: "forbidden" });
    await expect(resolvePath(member, "private", "")).resolves.toBeTruthy();
  });
});
