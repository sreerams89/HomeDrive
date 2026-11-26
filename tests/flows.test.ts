import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as setup } from "@/app/api/setup/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as loginTotp } from "@/app/api/auth/login/totp/route";
import { POST as forgot } from "@/app/api/auth/forgot/route";
import { GET as me } from "@/app/api/auth/me/route";
import { POST as changePassword } from "@/app/api/account/password/route";
import { POST as totpStart } from "@/app/api/account/totp/start/route";
import { POST as totpEnable } from "@/app/api/account/totp/enable/route";
import { POST as logoutAll } from "@/app/api/account/logout-all/route";
import { GET as listUsersRoute, POST as createUser } from "@/app/api/admin/users/route";
import { PATCH as patchUser, DELETE as deleteUser } from "@/app/api/admin/users/[id]/route";
import { POST as resetPassword } from "@/app/api/admin/users/[id]/reset-password/route";
import { GET as listFiles } from "@/app/api/files/list/route";
import { POST as deleteFiles } from "@/app/api/files/delete/route";
import { PUT as upload } from "@/app/api/files/upload/route";
import { totpAt, base32Decode } from "@/lib/auth/totp";
import { resetUserCache } from "@/lib/auth/users";
import { makeEnv } from "./helpers";

let env: ReturnType<typeof makeEnv>;

beforeAll(() => {
  env = makeEnv();
  process.env.HOMEDRIVE_SETUP_CODE = "TEST-CODE-1234";
  fs.mkdirSync(path.join(env.drive, "Photos"));
  fs.writeFileSync(path.join(env.drive, "Photos", "a.jpg"), "jpg");
  fs.writeFileSync(path.join(env.drive, "shared.txt"), "hello");
});
afterAll(() => env.cleanup());

interface Call {
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
  rawBody?: BodyInit;
}

type AnyHandler = (request: Request, context: never) => Promise<Response> | Response;

async function call(handler: AnyHandler, method: string, url: string, opts: Call = {}, context?: unknown) {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.cookie) headers.cookie = opts.cookie;
  let body: BodyInit | undefined = opts.rawBody;
  if (opts.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  const request = new Request(`http://localhost:47310${url}`, { method, headers, body });
  const res = await handler(request, (context ?? {}) as never);
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    // not JSON
  }
  const set = res.headers.get("set-cookie");
  return { status: res.status, json, cookie: set ? set.split(";")[0] : undefined };
}

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const PASSWORD = "correct-horse-battery";

describe("account lifecycle", () => {
  let adminCookie = "";
  let adminCodes: string[] = [];
  let memberId = "";
  let memberCookie = "";

  it("blocks setup with a wrong code and succeeds with the right one", async () => {
    expect((await call(setup, "POST", "/api/setup", { body: { code: "WRONG", username: "nile", password: PASSWORD } })).status).toBe(403);
    const ok = await call(setup, "POST", "/api/setup", { body: { code: "test-code-1234", username: "Nile", password: PASSWORD } });
    expect(ok.status).toBe(200);
    expect(ok.json.recoveryCodes).toHaveLength(10);
    adminCodes = ok.json.recoveryCodes as string[];
    adminCookie = ok.cookie!;
    expect((await call(setup, "POST", "/api/setup", { body: { code: "test-code-1234", username: "second", password: PASSWORD } })).status).toBe(403);
  });

  it("rejects weak passwords and cross-site posts", async () => {
    const weak = await call(login, "POST", "/api/auth/login", { body: { username: "nile", password: "x" } });
    expect(weak.status).toBe(401);
    const csrf = await call(createUser, "POST", "/api/admin/users", { cookie: adminCookie, headers: { origin: "https://evil.example" }, body: { username: "evil" } });
    expect(csrf.status).toBe(403);
  });

  it("turns on two-step login and requires the code", async () => {
    const start = await call(totpStart, "POST", "/api/account/totp/start", { cookie: adminCookie, body: { password: PASSWORD } });
    expect(start.status).toBe(200);
    const secret = start.json.secret as string;
    const wrong = await call(totpEnable, "POST", "/api/account/totp/enable", { cookie: adminCookie, body: { pending: start.json.pending, code: "000000" } });
    expect(wrong.status).toBe(400);
    const code = totpAt(secret, Math.floor(Date.now() / 30000));
    expect((await call(totpEnable, "POST", "/api/account/totp/enable", { cookie: adminCookie, body: { pending: start.json.pending, code } })).status).toBe(200);

    const step1 = await call(login, "POST", "/api/auth/login", { body: { username: "nile", password: PASSWORD } });
    expect(step1.json.needTotp).toBe(true);
    expect(step1.cookie).toBeUndefined();
    const replay = await call(loginTotp, "POST", "/api/auth/login/totp", { body: { ticket: step1.json.ticket, code } });
    expect(replay.status).toBe(401);
    const next = totpAt(secret, Math.floor(Date.now() / 30000) + 1);
    const good = await call(loginTotp, "POST", "/api/auth/login/totp", { body: { ticket: step1.json.ticket, code: next } });
    expect(good.status).toBe(200);
    expect(good.cookie).toContain("hd_session=");
    expect(base32Decode(secret).length).toBe(20);
  });

  it("lets a recovery code finish the 2-step sign-in once", async () => {
    const step1 = await call(login, "POST", "/api/auth/login", { body: { username: "nile", password: PASSWORD } });
    const code = adminCodes[0];
    const ok = await call(loginTotp, "POST", "/api/auth/login/totp", { body: { ticket: step1.json.ticket, code } });
    expect(ok.status).toBe(200);
    const again = await call(loginTotp, "POST", "/api/auth/login/totp", { body: { ticket: step1.json.ticket, code } });
    expect(again.status).toBe(401);
  });

  it("creates a member with a temporary password and forces a change", async () => {
    const created = await call(createUser, "POST", "/api/admin/users", { cookie: adminCookie, body: { username: "Priya" } });
    expect(created.status).toBe(201);
    memberId = (created.json.user as { id: string }).id;
    const temp = created.json.temporaryPassword as string;
    const signIn = await call(login, "POST", "/api/auth/login", { body: { username: "priya", password: temp } });
    expect(signIn.json.mustChangePassword).toBe(true);
    memberCookie = signIn.cookie!;

    const blocked = await call(listFiles, "GET", "/api/files/list?space=shared&path=", { cookie: memberCookie });
    expect(blocked.status).toBe(403);
    expect(blocked.json.error).toBe("password_change_required");
    expect((await call(me, "GET", "/api/auth/me", { cookie: memberCookie })).status).toBe(200);

    const changed = await call(changePassword, "POST", "/api/account/password", { cookie: memberCookie, body: { current: temp, next: "river-lantern-maple-9" } });
    expect(changed.status).toBe(200);
    expect(changed.json.recoveryCodes).toHaveLength(10);
    memberCookie = changed.cookie!;
    expect((await call(listFiles, "GET", "/api/files/list?space=shared&path=", { cookie: memberCookie })).status).toBe(200);
  });

  it("keeps deletes off for members until the admin allows them", async () => {
    const denied = await call(deleteFiles, "POST", "/api/files/delete", { cookie: memberCookie, body: { space: "shared", paths: ["shared.txt"], permanent: true } });
    expect(denied.status).toBe(403);
    expect(fs.existsSync(path.join(env.drive, "shared.txt"))).toBe(true);
    const list = await call(listFiles, "GET", "/api/files/list?space=shared&path=", { cookie: memberCookie });
    expect((list.json.permissions as { delete: boolean }).delete).toBe(false);

    expect((await call(patchUser, "PATCH", `/api/admin/users/${memberId}`, { cookie: adminCookie, body: { sharedAccess: false } }, ctx(memberId))).status).toBe(200);
    expect((await call(listFiles, "GET", "/api/files/list?space=shared&path=", { cookie: memberCookie })).status).toBe(403);
    expect((await call(listFiles, "GET", "/api/files/list?space=private&path=", { cookie: memberCookie })).status).toBe(200);

    await call(patchUser, "PATCH", `/api/admin/users/${memberId}`, { cookie: adminCookie, body: { sharedAccess: true, canDelete: true } }, ctx(memberId));
    const ok = await call(deleteFiles, "POST", "/api/files/delete", { cookie: memberCookie, body: { space: "shared", paths: ["shared.txt"], permanent: true } });
    expect(ok.status).toBe(200);
    expect(fs.existsSync(path.join(env.drive, "shared.txt"))).toBe(false);
  });

  it("gives each member a private folder the others can't reach", async () => {
    const put = await call(upload, "PUT", "/api/files/upload?space=private&path=&name=secret.txt", { cookie: memberCookie, rawBody: "private words" });
    expect(put.status).toBe(201);
    const mine = await call(listFiles, "GET", "/api/files/list?space=private&path=", { cookie: memberCookie });
    expect((mine.json.entries as { name: string }[]).map((e) => e.name)).toEqual(["secret.txt"]);
    const admins = await call(listFiles, "GET", "/api/files/list?space=private&path=", { cookie: adminCookie });
    expect(admins.json.entries).toEqual([]);
    const shared = await call(listFiles, "GET", "/api/files/list?space=shared&path=", { cookie: adminCookie });
    expect((shared.json.entries as { name: string }[]).map((e) => e.name)).not.toContain(".homedrive");
    const peek = await call(listFiles, "GET", "/api/files/list?space=shared&path=.homedrive%2Fprivate", { cookie: adminCookie });
    expect(peek.status).toBe(404);
  });

  it("resets a forgotten password with a recovery code and signs old sessions out", async () => {
    const codes = (await call(changePassword, "POST", "/api/account/password", { cookie: memberCookie, body: { current: "river-lantern-maple-9", next: "granite-orchid-sunrise-4" } }));
    memberCookie = codes.cookie!;
    const stolen = memberCookie;
    const bad = await call(forgot, "POST", "/api/auth/forgot", { body: { username: "priya", method: "recovery", code: "AAAAA-AAAAA", newPassword: "another-long-passphrase" } });
    expect(bad.status).toBe(401);
    const memberRecord = JSON.parse(fs.readFileSync(path.join(env.data, "users.json"), "utf8")).users.find((u: { username: string }) => u.username === "priya");
    expect(memberRecord.recoveryCodes).toHaveLength(10);
    expect(memberRecord.passwordHash).not.toContain("passphrase");
    expect(JSON.stringify(memberRecord)).not.toMatch(/[A-Z2-9]{5}-[A-Z2-9]{5}/);
    const reset = await call(resetPassword, "POST", `/api/admin/users/${memberId}/reset-password`, { cookie: adminCookie, body: {} }, ctx(memberId));
    expect(reset.status).toBe(200);
    expect((await call(me, "GET", "/api/auth/me", { cookie: stolen })).status).toBe(401);
  });

  it("recovers the admin with a recovery code", async () => {
    const reset = await call(forgot, "POST", "/api/auth/forgot", { body: { username: "nile", method: "recovery", code: adminCodes[5].toLowerCase(), newPassword: "brand-new-admin-pass" } });
    expect(reset.status).toBe(200);
    expect(reset.json.recoveryCodesLeft).toBe(8);
    expect((await call(me, "GET", "/api/auth/me", { cookie: adminCookie })).status).toBe(401);
    const step1 = await call(login, "POST", "/api/auth/login", { body: { username: "nile", password: "brand-new-admin-pass" } });
    expect(step1.json.needTotp).toBe(true);
  });

  it("protects the last admin and supports logging out everywhere", async () => {
    resetUserCache();
    const users = JSON.parse(fs.readFileSync(path.join(env.data, "users.json"), "utf8")).users as { id: string; username: string }[];
    const adminId = users.find((u) => u.username === "nile")!.id;
    const step1 = await call(login, "POST", "/api/auth/login", { body: { username: "nile", password: "brand-new-admin-pass" } });
    const secretRecord = JSON.parse(fs.readFileSync(path.join(env.data, "users.json"), "utf8")).users.find((u: { username: string }) => u.username === "nile");
    expect(secretRecord.totp.secretEnc).not.toMatch(/^[A-Z2-7]{32}$/);
    const { decryptSecret } = await import("@/lib/auth/totp");
    const secret = decryptSecret(secretRecord.totp.secretEnc);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 65_000 });
    const code = totpAt(secret, Math.floor(Date.now() / 30000));
    const signed = await call(loginTotp, "POST", "/api/auth/login/totp", { body: { ticket: step1.json.ticket, code } });
    vi.useRealTimers();
    adminCookie = signed.cookie!;
    expect((await call(deleteUser, "DELETE", `/api/admin/users/${adminId}`, { cookie: adminCookie }, ctx(adminId))).status).toBe(409);
    expect((await call(patchUser, "PATCH", `/api/admin/users/${adminId}`, { cookie: adminCookie, body: { role: "member" } }, ctx(adminId))).status).toBe(409);
    const list = await call(listUsersRoute, "GET", "/api/admin/users", { cookie: adminCookie });
    expect((list.json.users as unknown[]).length).toBe(2);
    const out = await call(logoutAll, "POST", "/api/account/logout-all", { cookie: adminCookie, body: {} });
    expect(out.status).toBe(200);
    expect((await call(me, "GET", "/api/auth/me", { cookie: adminCookie })).status).toBe(401);
    expect((await call(me, "GET", "/api/auth/me", { cookie: out.cookie })).status).toBe(200);
  });

  it("locks out repeated wrong passwords", async () => {
    let status = 0;
    for (let i = 0; i < 10; i++) {
      status = (await call(login, "POST", "/api/auth/login", { body: { username: "priya", password: "wrong-wrong-wrong" } })).status;
    }
    expect(status).toBe(429);
  });
});

describe("admin-recover script", () => {
  it("writes a password the app accepts and forces a change", async () => {
    const { execFileSync } = await import("node:child_process");
    const script = path.resolve(import.meta.dirname, "../scripts/admin-recover.mjs");
    const out = execFileSync("node", [script, "nile", "--disable-2fa"], {
      env: { ...process.env, HOMEDRIVE_DATA: env.data },
      encoding: "utf8",
    });
    const temp = /Temporary password: (\S+)/.exec(out)![1];
    resetUserCache();
    const signIn = await call(login, "POST", "/api/auth/login", { body: { username: "nile", password: temp } });
    expect(signIn.status).toBe(200);
    expect(signIn.json.needTotp).toBeUndefined();
    expect(signIn.json.mustChangePassword).toBe(true);
  });
});
