import { ApiError, authenticate, json, logActivity, readJson, route, str } from "@/lib/http/api";
import { assertNotLimited } from "@/lib/auth/flows";
import { verifyPassword } from "@/lib/auth/password";
import { limiters } from "@/lib/auth/ratelimit";
import { generateRecoveryCodes } from "@/lib/auth/recovery";
import { mutateUsers } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const { user } = authenticate(request);
  const body = await readJson(request);
  const password = str(body, "password", { max: 300 });
  const key = `codes:${user.username}`;
  assertNotLimited(limiters.sensitive.retryAfter(key));
  if (!(await verifyPassword(password, user.passwordHash))) {
    limiters.sensitive.fail(key);
    throw new ApiError(401, "bad_credentials", "Your password is incorrect.");
  }
  limiters.sensitive.reset(key);
  const { codes, records } = generateRecoveryCodes();
  await mutateUsers((users) => {
    users.find((x) => x.id === user.id)!.recoveryCodes = records;
  });
  logActivity(request, "recovery_codes_regenerated", user.username);
  return json({ ok: true, recoveryCodes: codes });
});
