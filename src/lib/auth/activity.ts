import fsp from "node:fs/promises";
import path from "node:path";
import { config } from "@/lib/config";

export type ActivityType =
  | "setup"
  | "login"
  | "login_failed"
  | "logout"
  | "logout_all"
  | "password_changed"
  | "password_reset_recovery"
  | "password_reset_admin"
  | "recovery_codes_regenerated"
  | "totp_enabled"
  | "totp_disabled"
  | "user_created"
  | "user_updated"
  | "user_deleted"
  | "delete_files"
  | "emergency_reset";

export interface ActivityEvent {
  ts: number;
  type: ActivityType;
  username?: string;
  ip?: string;
  device?: string;
  detail?: string;
}

const MAX_LOG_BYTES = 1024 * 1024;
let writeChain: Promise<unknown> = Promise.resolve();

function logPath(): string {
  return path.join(config.dataDir, "activity.log");
}

export function describeDevice(userAgent: string | null): string {
  if (!userAgent) return "Unknown device";
  const os = /Android/i.test(userAgent)
    ? "Android"
    : /iPhone|iPad|iOS/i.test(userAgent)
      ? "iPhone/iPad"
      : /Windows/i.test(userAgent)
        ? "Windows"
        : /Mac OS X|Macintosh/i.test(userAgent)
          ? "Mac"
          : /Linux/i.test(userAgent)
            ? "Linux"
            : "Unknown OS";
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Firefox\//.test(userAgent)
      ? "Firefox"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "Browser";
  return `${browser} on ${os}`;
}

export function recordActivity(event: Omit<ActivityEvent, "ts">): void {
  const line = JSON.stringify({ ts: Date.now(), ...event }) + "\n";
  writeChain = writeChain
    .then(async () => {
      await fsp.mkdir(config.dataDir, { recursive: true, mode: 0o700 });
      const file = logPath();
      try {
        const st = await fsp.stat(file);
        if (st.size > MAX_LOG_BYTES) await fsp.rename(file, `${file}.1`);
      } catch {
        // first write
      }
      await fsp.appendFile(file, line, { mode: 0o600 });
    })
    .catch(() => undefined);
}

export async function recentActivity(options: {
  username?: string;
  limit?: number;
}): Promise<ActivityEvent[]> {
  const limit = options.limit ?? 50;
  const files = [logPath(), `${logPath()}.1`];
  const events: ActivityEvent[] = [];
  for (const file of files) {
    let text = "";
    try {
      text = await fsp.readFile(file, "utf8");
    } catch {
      continue;
    }
    for (const line of text.split("\n")) {
      if (!line) continue;
      try {
        events.push(JSON.parse(line) as ActivityEvent);
      } catch {
        // skip a damaged line
      }
    }
  }
  const filtered = options.username
    ? events.filter((e) => e.username === options.username)
    : events;
  return filtered.sort((a, b) => b.ts - a.ts).slice(0, limit);
}
