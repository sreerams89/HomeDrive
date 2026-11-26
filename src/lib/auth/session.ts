import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "@/lib/config";
import { deriveKey } from "./keys";
import { findUserById } from "./users";
import type { UserRecord } from "./types";

export const SESSION_COOKIE = "hd_session";
const REISSUE_AFTER_MS = 24 * 3600 * 1000;

interface Payload {
  uid: string;
  sv: number;
  iat: number;
  exp: number;
  kind: "session" | "totp";
}

function sign(body: string): string {
  return createHmac("sha256", deriveKey("session")).update(body).digest("base64url");
}

function encode(payload: Payload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(token: string | undefined | null): Payload | null {
  if (!token) return null;
  const [body, mac, extra] = token.split(".");
  if (!body || !mac || extra !== undefined) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(mac);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload;
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function createSessionToken(user: UserRecord): string {
  const now = Date.now();
  return encode({
    uid: user.id,
    sv: user.sessionVersion,
    iat: now,
    exp: now + config.sessionDays * 24 * 3600 * 1000,
    kind: "session",
  });
}

/** Short-lived proof that the password step passed; exchanged after the 2FA code. */
export function createTotpTicket(user: UserRecord): string {
  const now = Date.now();
  return encode({
    uid: user.id,
    sv: user.sessionVersion,
    iat: now,
    exp: now + 5 * 60 * 1000,
    kind: "totp",
  });
}

export function verifyTotpTicket(token: string): UserRecord | null {
  const payload = decode(token);
  if (!payload || payload.kind !== "totp") return null;
  const user = findUserById(payload.uid);
  if (!user || user.disabled || user.sessionVersion !== payload.sv) return null;
  return user;
}

export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      out[key] = part.slice(idx + 1).trim();
    }
  }
  return out;
}

export interface SessionInfo {
  user: UserRecord;
  needsReissue: boolean;
}

export function sessionFromCookieHeader(header: string | null | undefined): SessionInfo | null {
  const payload = decode(parseCookies(header)[SESSION_COOKIE]);
  if (!payload || payload.kind !== "session") return null;
  const user = findUserById(payload.uid);
  if (!user || user.disabled || user.sessionVersion !== payload.sv) return null;
  return { user, needsReissue: Date.now() - payload.iat > REISSUE_AFTER_MS };
}

export function isSecureRequest(request: Request): boolean {
  const setting = config.cookieSecure;
  if (setting !== "auto") return setting;
  const proto = request.headers.get("x-forwarded-proto");
  if (config.trustProxy && proto) return proto.split(",")[0].trim() === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookie(token: string, secure: boolean): string {
  const maxAge = config.sessionDays * 24 * 3600;
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearedSessionCookie(secure: boolean): string {
  return [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0", secure ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
}
