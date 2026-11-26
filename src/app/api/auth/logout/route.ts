import { assertSameOrigin, json, logActivity, route } from "@/lib/http/api";
import { clearedSessionCookie, isSecureRequest, sessionFromCookieHeader } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  assertSameOrigin(request);
  const session = sessionFromCookieHeader(request.headers.get("cookie"));
  if (session) logActivity(request, "logout", session.user.username);
  const response = json({ ok: true });
  response.headers.append("Set-Cookie", clearedSessionCookie(isSecureRequest(request)));
  return response;
});
