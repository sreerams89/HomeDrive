import { randomUUID } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { config } from "@/lib/config";
import type { UserRecord } from "./types";

interface Store {
  version: 1;
  users: UserRecord[];
}

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

let cache: { mtimeMs: number; store: Store } | null = null;
let queue: Promise<unknown> = Promise.resolve();

function storePath(): string {
  return path.join(config.dataDir, "users.json");
}

function readStore(): Store {
  const file = storePath();
  let mtimeMs = -1;
  try {
    mtimeMs = fs.statSync(file).mtimeMs;
  } catch {
    cache = null;
    return { version: 1, users: [] };
  }
  if (cache && cache.mtimeMs === mtimeMs) return cache.store;
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Store;
  cache = { mtimeMs, store: parsed };
  return parsed;
}

async function writeStore(store: Store): Promise<void> {
  await fsp.mkdir(config.dataDir, { recursive: true, mode: 0o700 });
  const file = storePath();
  const tmp = `${file}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
  await fsp.rename(tmp, file);
  cache = { mtimeMs: fs.statSync(file).mtimeMs, store };
}

export function resetUserCache(): void {
  cache = null;
}

export function normalizeUsername(input: string): string {
  return (input ?? "").trim().toLowerCase();
}

export function usernameProblem(username: string): string | null {
  if (!USERNAME_RE.test(username)) {
    return "Usernames are 3-32 characters: letters, numbers, dots, dashes or underscores.";
  }
  return null;
}

export function listUsers(): UserRecord[] {
  return readStore().users;
}

export function hasUsers(): boolean {
  return readStore().users.length > 0;
}

export function findUserById(id: string): UserRecord | undefined {
  return readStore().users.find((u) => u.id === id);
}

export function findUserByUsername(username: string): UserRecord | undefined {
  const wanted = normalizeUsername(username);
  return readStore().users.find((u) => u.username === wanted);
}

/** Runs a mutation one at a time so concurrent requests can't overwrite each other. */
export function mutateUsers<T>(fn: (users: UserRecord[]) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const current = readStore();
    const draft: Store = { version: 1, users: structuredClone(current.users) };
    const result = await fn(draft.users);
    await writeStore(draft);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

export function newUserRecord(input: {
  username: string;
  passwordHash: string;
  role: UserRecord["role"];
  mustChangePassword?: boolean;
  canDelete?: boolean;
  sharedAccess?: boolean;
  recoveryCodes: UserRecord["recoveryCodes"];
}): UserRecord {
  const now = Date.now();
  return {
    id: randomUUID(),
    username: input.username,
    role: input.role,
    passwordHash: input.passwordHash,
    mustChangePassword: input.mustChangePassword ?? false,
    canDelete: input.canDelete ?? false,
    sharedAccess: input.sharedAccess ?? true,
    disabled: false,
    sessionVersion: 1,
    recoveryCodes: input.recoveryCodes,
    createdAt: now,
    passwordChangedAt: now,
  };
}
