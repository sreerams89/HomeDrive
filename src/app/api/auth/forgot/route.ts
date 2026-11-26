import { ApiError, assertSameOrigin, json, logActivity, readJson, route, str } from "@/lib/http/api";
import { assertNotLimited, ipKey } from "@/lib/auth/flows";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { limiters } from "@/lib/auth/ratelimit";
import { findRecoveryCode } from "@/lib/auth/recovery";
import { decryptSecret, verifyTotp } from "@/lib/auth/totp";
import { findUserByUsername, mutateUsers, normalizeUsername } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  assertSameOrigin(request);
  const body = await readJson(request);
  const username = normalizeUsername(str(body, "username", { max: 64 }));
  const method = str(body, "method", { max: 16 });
  const code = str(body, "code", { max: 64 });
  const newPassword = str(body, "newPassword", { max: 300 });
  const ip = ipKey(request);

  if (method !== "recovery" && method !== "totp") {
    throw new ApiError(400, "invalid", "Choose how to verify.");
  }
  assertNotLimited(Math.max(limiters.recoveryIp.retryAfter(ip), limiters.recoveryUser.retryAfter(username)));

  const fail = (): never => {
    limiters.recoveryIp.fail(ip);
    limiters.recoveryUser.fail(username);
    logActivity(request, "login_failed", username, "Failed password reset attempt");
    throw new ApiError(401, "bad_recovery", "That username or code didn't work.");
  };

  const user = findUserByUsername(username);
  if (!user || user.disabled) return fail();

  let recoveryIndex = -1;
  let totpCounter: number | null = null;
  if (method === "recovery") {
    recoveryIndex = findRecoveryCode(user.recoveryCodes, code);
    if (recoveryIndex < 0) return fail();
  } else {
    if (!user.totp) return fail();
    totpCounter = verifyTotp(decryptSecret(user.totp.secretEnc), code, user.totp.lastCounter ?? -1);
    if (totpCounter === null) return fail();
  }

  const problem = passwordProblem(newPassword, user.username);
  if (problem) throw new ApiError(400, "weak_password", problem);
  const passwordHash = await hashPassword(newPassword);

  const left = await mutateUsers((users) => {
    const u = users.find((x) => x.id === user.id)!;
    if (method === "recovery") {
      if (u.recoveryCodes[recoveryIndex]?.usedAt) throw new ApiError(401, "bad_recovery", "That code was already used.");
      u.recoveryCodes[recoveryIndex].usedAt = Date.now();
    } else if (u.totp && totpCounter !== null) {
      u.totp.lastCounter = totpCounter;
    }
    u.passwordHash = passwordHash;
    u.passwordChangedAt = Date.now();
    u.mustChangePassword = false;
    u.sessionVersion += 1;
    return u.recoveryCodes.filter((c) => !c.usedAt).length;
  });
  limiters.recoveryUser.reset(username);
  limiters.loginUser.reset(username);
  logActivity(request, "password_reset_recovery", user.username, `Reset using ${method === "totp" ? "authenticator code" : "a recovery code"}`);
  return json({ ok: true, recoveryCodesLeft: left });
});
