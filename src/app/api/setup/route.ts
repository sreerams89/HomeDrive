import { config } from "@/lib/config";
import { ApiError, assertSameOrigin, json, logActivity, readJson, route, str, withSessionCookie } from "@/lib/http/api";
import { assertNotLimited, constantTimeEqual, ipKey } from "@/lib/auth/flows";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { limiters } from "@/lib/auth/ratelimit";
import { generateRecoveryCodes } from "@/lib/auth/recovery";
import {
  hasUsers,
  mutateUsers,
  newUserRecord,
  normalizeUsername,
  usernameProblem,
} from "@/lib/auth/users";
import { toPublicUser } from "@/lib/auth/types";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const open = !hasUsers();
  return json({ needsSetup: open && config.setupCode !== "", firstRun: open, setupCodeConfigured: config.setupCode !== "" });
});

function cleanCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export const POST = route(async (request) => {
  assertSameOrigin(request);
  const ip = ipKey(request);
  assertNotLimited(limiters.setup.retryAfter(ip));
  if (hasUsers() || !config.setupCode) {
    throw new ApiError(403, "setup_closed", "Setup is already complete.");
  }
  const body = await readJson(request);
  const code = str(body, "code", { max: 100 });
  const username = normalizeUsername(str(body, "username", { max: 64 }));
  const password = str(body, "password", { max: 300 });

  if (!constantTimeEqual(cleanCode(code), cleanCode(config.setupCode))) {
    limiters.setup.fail(ip);
    throw new ApiError(403, "bad_setup_code", "That setup code isn't right.");
  }
  const userProblem = usernameProblem(username);
  if (userProblem) throw new ApiError(400, "invalid_username", userProblem);
  const pwProblem = passwordProblem(password, username);
  if (pwProblem) throw new ApiError(400, "weak_password", pwProblem);

  const passwordHash = await hashPassword(password);
  const { codes, records } = generateRecoveryCodes();
  const user = await mutateUsers((users) => {
    if (users.length > 0) throw new ApiError(403, "setup_closed", "Setup is already complete.");
    const created = newUserRecord({
      username,
      passwordHash,
      role: "admin",
      canDelete: true,
      sharedAccess: true,
      recoveryCodes: records,
    });
    users.push(created);
    return created;
  });
  logActivity(request, "setup", user.username, "Admin account created");
  return withSessionCookie(request, json({ ok: true, user: toPublicUser(user), recoveryCodes: codes }), user);
});
