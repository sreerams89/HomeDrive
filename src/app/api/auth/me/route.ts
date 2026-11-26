import { authenticate, json, route, withSessionCookie } from "@/lib/http/api";
import { toPublicUser } from "@/lib/auth/types";

export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const { user, needsReissue } = authenticate(request, { allowMustChange: true });
  const response = json({ user: toPublicUser(user) });
  return needsReissue ? withSessionCookie(request, response, user) : response;
});
