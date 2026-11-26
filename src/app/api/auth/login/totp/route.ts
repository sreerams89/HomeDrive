import { ApiError, assertSameOrigin, logActivity, readJson, route, str } from "@/lib/http/api";
import { assertNotLimited, ipKey, loginSuccess } from "@/lib/auth/flows";
import { limiters } from "@/lib/auth/ratelimit";
import { findRecoveryCode, normalizeCode } from "@/lib/auth/recovery";
import { verifyTotpTicket } from "@/lib/auth/session";
import { decryptSecret, verifyTotp } from "@/lib/auth/totp";
import { findUserById, mutateUsers } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  assertSameOrigin(request);
  const body = await readJson(request);
  const ticket = str(body, "ticket", { max: 2000 });
  const code = str(body, "code", { max: 64 });
  const ip = ipKey(request);

  const ticketUser = verifyTotpTicket(ticket);
  if (!ticketUser || !ticketUser.totp) {
    throw new ApiError(401, "ticket_expired", "That sign-in expired. Please start again.");
  }
  const key = `totp:${ticketUser.username}`;
  assertNotLimited(Math.max(limiters.loginIp.retryAfter(ip), limiters.loginUser.retryAfter(key)));

  const fail = (): never => {
    limiters.loginIp.fail(ip);
    limiters.loginUser.fail(key);
    logActivity(request, "login_failed", ticketUser.username, "Wrong two-step code");
    throw new ApiError(401, "bad_code", "That code didn't work. Try again.");
  };

  const isRecovery = normalizeCode(code).length === 10;
  if (isRecovery) {
    const index = findRecoveryCode(ticketUser.recoveryCodes, code);
    if (index < 0) fail();
    await mutateUsers((users) => {
      const u = users.find((x) => x.id === ticketUser.id);
      if (u && !u.recoveryCodes[index].usedAt) u.recoveryCodes[index].usedAt = Date.now();
    });
  } else {
    const secret = decryptSecret(ticketUser.totp.secretEnc);
    const counter = verifyTotp(secret, code, ticketUser.totp.lastCounter ?? -1);
    if (counter === null) fail();
    await mutateUsers((users) => {
      const u = users.find((x) => x.id === ticketUser.id);
      if (u?.totp) u.totp.lastCounter = counter as number;
    });
  }
  limiters.loginUser.reset(key);
  const fresh = findUserById(ticketUser.id)!;
  return loginSuccess(request, fresh);
});
