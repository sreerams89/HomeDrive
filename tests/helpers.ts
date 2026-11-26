import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetKeyCache } from "@/lib/auth/keys";
import { resetUserCache } from "@/lib/auth/users";
import { invalidateDriveStatus } from "@/lib/drive/status";
import type { UserRecord } from "@/lib/auth/types";

export function makeEnv() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "homedrive-test-"));
  const drive = path.join(base, "drive");
  const data = path.join(base, "data");
  fs.mkdirSync(drive);
  fs.mkdirSync(data);
  process.env.HOMEDRIVE_ROOT = drive;
  process.env.HOMEDRIVE_DATA = data;
  process.env.HOMEDRIVE_MOUNT_CHECK = "off";
  delete process.env.HOMEDRIVE_READONLY;
  resetKeyCache();
  resetUserCache();
  invalidateDriveStatus();
  return {
    base,
    drive,
    data,
    cleanup: () => fs.rmSync(base, { recursive: true, force: true }),
  };
}

export function fakeUser(overrides: Partial<UserRecord> = {}): UserRecord {
  return {
    id: "u1",
    username: "tester",
    role: "admin",
    passwordHash: "",
    mustChangePassword: false,
    canDelete: true,
    sharedAccess: true,
    disabled: false,
    sessionVersion: 1,
    recoveryCodes: [],
    createdAt: 0,
    passwordChangedAt: 0,
    ...overrides,
  };
}
