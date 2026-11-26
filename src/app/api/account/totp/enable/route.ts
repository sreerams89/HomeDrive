import { ApiError, authenticate, json, logActivity, readJson, route, str } from "@/lib/http/api";
import { assertNotLimited } from "@/lib/auth/flows";
import { limiters } from "@/lib/auth/ratelimit";
import { decryptSecret, encryptSecret, verifyTotp } from "@/lib/auth/totp";
import { mutateUsers } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const { user } = authenticate(request);
  const body = await readJson(request);
  const pending = str(body, "pending", { max: 1000 });
  const code = str(body, "code", { max: 16 });
  const key = `totp-enable:${user.username}`;
  assertNotLimited(limiters.sensitive.retryAfter(key));

  let secret: string;
  try {
    secret = decryptSecret(pending);
  } catch {
    throw new ApiError(400, "invalid", "That setup expired. Start again.");
  }
  const counter = verifyTotp(secret, code);
  if (counter === null) {
    limiters.sensitive.fail(key);
    throw new ApiError(400, "bad_code", "That code didn't match. Check the time on your phone and try again.");
  }
  limiters.sensitive.reset(key);
  await mutateUsers((users) => {
    const u = users.find((x) => x.id === user.id)!;
    u.totp = { secretEnc: encryptSecret(secret), enabledAt: Date.now(), lastCounter: counter };
  });
  logActivity(request, "totp_enabled", user.username);
  return json({ ok: true });
});
