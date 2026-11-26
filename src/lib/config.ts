import path from "node:path";

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export type MountCheckMode = "auto" | "off";

export const config = {
  get driveRoot(): string {
    return path.resolve(process.env.HOMEDRIVE_ROOT || "/drive");
  },
  get dataDir(): string {
    return path.resolve(process.env.HOMEDRIVE_DATA || "/data");
  },
  get setupCode(): string {
    return (process.env.HOMEDRIVE_SETUP_CODE || "").trim();
  },
  get readOnly(): boolean {
    return flag(process.env.HOMEDRIVE_READONLY, false);
  },
  get mountCheck(): MountCheckMode {
    return process.env.HOMEDRIVE_MOUNT_CHECK === "off" ? "off" : "auto";
  },
  get trustProxy(): boolean {
    return flag(process.env.HOMEDRIVE_TRUST_PROXY, true);
  },
  get cookieSecure(): "auto" | boolean {
    const v = process.env.HOMEDRIVE_COOKIE_SECURE;
    if (v === undefined || v === "" || v === "auto") return "auto";
    return flag(v, true);
  },
  get sessionDays(): number {
    const n = Number(process.env.HOMEDRIVE_SESSION_DAYS);
    return Number.isFinite(n) && n >= 1 && n <= 365 ? Math.floor(n) : 30;
  },
  get minFreeBytes(): number {
    return 64 * 1024 * 1024;
  },
};

export const APP_NAME = "HomeDrive";
export const HIDDEN_DIR = ".homedrive";
