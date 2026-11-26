import { createHash } from "node:crypto";
import { ApiError, clientIp, logActivity, withSessionCookie, json } from "@/lib/http/api";
import { limiters } from "./ratelimit";
import { toPublicUser, type UserRecord } from "./types";

export function ipKey(request: Request): string {
  return clientIp(request);
}

export function assertNotLimited(retryAfter: number): void {
  if (retryAfter > 0) {
    const minutes = Math.ceil(retryAfter / 60);
    throw new ApiError(
      429,
      "rate_limited",
      `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      { retryAfter },
    );
  }
}

export function loginSuccess(request: Request, user: UserRecord): Response {
  limiters.loginUser.reset(user.username);
  logActivity(request, "login", user.username);
  return withSessionCookie(
    request,
    json({ ok: true, mustChangePassword: user.mustChangePassword, user: toPublicUser(user) }),
    user,
  );
}

export function constantTimeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}
