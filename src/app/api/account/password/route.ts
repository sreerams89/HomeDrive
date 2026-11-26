import { ApiError, authenticate, json, logActivity, readJson, route, str, withSessionCookie } from "@/lib/http/api";
import { assertNotLimited, ipKey } from "@/lib/auth/flows";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { limiters } from "@/lib/auth/ratelimit";
import { generateRecoveryCodes } from "@/lib/auth/recovery";
import { findUserById, mutateUsers } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const { user } = authenticate(request, { allowMustChange: true });
  const body = await readJson(request);
  const current = str(body, "current", { max: 300 });
  const next = str(body, "next", { max: 300 });
  const key = `pw:${user.username}`;
  assertNotLimited(limiters.sensitive.retryAfter(key));

  if (!(await verifyPassword(current, user.passwordHash))) {
    limiters.sensitive.fail(key);
    logActivity(request, "login_failed", user.username, "Wrong current password while changing password");
    throw new ApiError(401, "bad_credentials", "Your current password is incorrect.");
  }
  if (current === next) throw new ApiError(400, "weak_password", "Choose a different password from the current one.");
  const problem = passwordProblem(next, user.username);
  if (problem) throw new ApiError(400, "weak_password", problem);
  limiters.sensitive.reset(key);

  const passwordHash = await hashPassword(next);
  let newCodes: string[] | null = null;
  await mutateUsers((users) => {
    const u = users.find((x) => x.id === user.id)!;
    u.passwordHash = passwordHash;
    u.passwordChangedAt = Date.now();
    u.mustChangePassword = false;
    u.sessionVersion += 1;
    if (u.recoveryCodes.length === 0) {
      const generated = generateRecoveryCodes();
      u.recoveryCodes = generated.records;
      newCodes = generated.codes;
    }
  });
  logActivity(request, "password_changed", user.username);
  return withSessionCookie(request, json({ ok: true, recoveryCodes: newCodes }), findUserById(user.id)!);
});
