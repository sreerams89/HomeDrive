import QRCode from "qrcode";
import { ApiError, authenticate, json, readJson, route, str } from "@/lib/http/api";
import { assertNotLimited } from "@/lib/auth/flows";
import { verifyPassword } from "@/lib/auth/password";
import { limiters } from "@/lib/auth/ratelimit";
import { encryptSecret, generateTotpSecret, otpauthUrl } from "@/lib/auth/totp";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const { user } = authenticate(request);
  const body = await readJson(request);
  const password = str(body, "password", { max: 300 });
  const key = `totp-start:${user.username}`;
  assertNotLimited(limiters.sensitive.retryAfter(key));
  if (!(await verifyPassword(password, user.passwordHash))) {
    limiters.sensitive.fail(key);
    throw new ApiError(401, "bad_credentials", "Your password is incorrect.");
  }
  if (user.totp) throw new ApiError(409, "already_enabled", "Two-step login is already on.");
  limiters.sensitive.reset(key);
  const secret = generateTotpSecret();
  const url = otpauthUrl(user.username, secret);
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 224, errorCorrectionLevel: "M" });
  return json({ secret, otpauth: url, qr, pending: encryptSecret(secret) });
});
