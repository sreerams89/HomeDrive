import { ApiError, assertSameOrigin, json, logActivity, readJson, route, str } from "@/lib/http/api";
import { assertNotLimited, ipKey, loginSuccess } from "@/lib/auth/flows";
import { burnPasswordCheck, verifyPassword } from "@/lib/auth/password";
import { limiters } from "@/lib/auth/ratelimit";
import { createTotpTicket } from "@/lib/auth/session";
import { findUserByUsername, normalizeUsername } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  assertSameOrigin(request);
  const body = await readJson(request);
  const username = normalizeUsername(str(body, "username", { max: 64 }));
  const password = str(body, "password", { max: 300 });
  const ip = ipKey(request);

  assertNotLimited(Math.max(limiters.loginIp.retryAfter(ip), limiters.loginUser.retryAfter(username)));

  const user = findUserByUsername(username);
  let valid = false;
  if (!user || user.disabled) {
    await burnPasswordCheck(password);
  } else {
    valid = await verifyPassword(password, user.passwordHash);
  }
  if (!valid || !user) {
    limiters.loginIp.fail(ip);
    limiters.loginUser.fail(username);
    logActivity(request, "login_failed", username);
    throw new ApiError(401, "bad_credentials", "Incorrect username or password.");
  }
  if (user.totp) {
    return json({ ok: true, needTotp: true, ticket: createTotpTicket(user) });
  }
  return loginSuccess(request, user);
});
