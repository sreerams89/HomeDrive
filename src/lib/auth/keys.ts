import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "@/lib/config";

let secret: Buffer | null = null;

function loadSecret(): Buffer {
  const fromEnv = process.env.HOMEDRIVE_SECRET;
  if (fromEnv && fromEnv.length >= 32) return Buffer.from(fromEnv, "utf8");
  const file = path.join(config.dataDir, "secret.key");
  try {
    const existing = fs.readFileSync(file, "utf8").trim();
    if (existing.length >= 32) return Buffer.from(existing, "hex");
  } catch {
    // generated below
  }
  fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
  const fresh = randomBytes(32);
  fs.writeFileSync(file, fresh.toString("hex"), { mode: 0o600, flag: "wx" });
  return fresh;
}

function root(): Buffer {
  if (!secret) {
    try {
      secret = loadSecret();
    } catch {
      // Another process created the file first.
      secret = Buffer.from(fs.readFileSync(path.join(config.dataDir, "secret.key"), "utf8").trim(), "hex");
    }
  }
  return secret;
}

export function deriveKey(purpose: string): Buffer {
  return createHmac("sha256", root()).update(`homedrive:${purpose}`).digest();
}

export function resetKeyCache(): void {
  secret = null;
}
