import { authenticate, json, logActivity, route, withSessionCookie } from "@/lib/http/api";
import { findUserById, mutateUsers } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const { user } = authenticate(request, { allowMustChange: true });
  await mutateUsers((users) => {
    users.find((x) => x.id === user.id)!.sessionVersion += 1;
  });
  logActivity(request, "logout_all", user.username);
  return withSessionCookie(request, json({ ok: true }), findUserById(user.id)!);
});
