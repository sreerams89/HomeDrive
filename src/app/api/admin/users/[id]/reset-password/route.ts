import { ApiError, authenticate, json, logActivity, readJson, requireAdmin, route } from "@/lib/http/api";
import { hashPassword, randomTempPassword } from "@/lib/auth/password";
import { mutateUsers } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route<Ctx>(async (request, { params }) => {
  const { user: admin } = authenticate(request);
  requireAdmin(admin);
  const { id } = await params;
  const body = await readJson(request).catch(() => ({}) as Record<string, unknown>);
  const temporaryPassword = randomTempPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  const username = await mutateUsers((users) => {
    const target = users.find((u) => u.id === id);
    if (!target) throw new ApiError(404, "not_found", "That user doesn't exist.");
    target.passwordHash = passwordHash;
    target.mustChangePassword = true;
    target.sessionVersion += 1;
    target.passwordChangedAt = Date.now();
    if (body.disableTotp === true) delete target.totp;
    return target.username;
  });
  logActivity(request, "password_reset_admin", admin.username, `Reset password for "${username}"`);
  return json({ ok: true, temporaryPassword });
});
