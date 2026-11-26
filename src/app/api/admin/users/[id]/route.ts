import { ApiError, authenticate, json, logActivity, readJson, requireAdmin, route } from "@/lib/http/api";
import { toPublicUser } from "@/lib/auth/types";
import { mutateUsers } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function otherActiveAdmins(users: { id: string; role: string; disabled: boolean }[], id: string): number {
  return users.filter((u) => u.id !== id && u.role === "admin" && !u.disabled).length;
}

export const PATCH = route<Ctx>(async (request, { params }) => {
  const { user: admin } = authenticate(request);
  requireAdmin(admin);
  const { id } = await params;
  const body = await readJson(request);

  const updated = await mutateUsers((users) => {
    const target = users.find((u) => u.id === id);
    if (!target) throw new ApiError(404, "not_found", "That user doesn't exist.");
    const demoting = body.role === "member" && target.role === "admin";
    const disabling = body.disabled === true && !target.disabled;
    if ((demoting || disabling) && otherActiveAdmins(users, id) === 0) {
      throw new ApiError(409, "last_admin", "There must be at least one active admin.");
    }
    if ((demoting || disabling) && target.id === admin.id) {
      throw new ApiError(409, "self_change", "You can't remove your own admin access or disable yourself.");
    }
    if (body.role === "admin" || body.role === "member") target.role = body.role;
    if (typeof body.canDelete === "boolean") target.canDelete = body.canDelete;
    if (typeof body.sharedAccess === "boolean") target.sharedAccess = body.sharedAccess;
    if (typeof body.disabled === "boolean") {
      target.disabled = body.disabled;
      if (body.disabled) target.sessionVersion += 1;
    }
    return target;
  });
  logActivity(request, "user_updated", admin.username, `Updated "${updated.username}"`);
  return json({ user: toPublicUser(updated) });
});

export const DELETE = route<Ctx>(async (request, { params }) => {
  const { user: admin } = authenticate(request);
  requireAdmin(admin);
  const { id } = await params;
  const removed = await mutateUsers((users) => {
    const index = users.findIndex((u) => u.id === id);
    if (index < 0) throw new ApiError(404, "not_found", "That user doesn't exist.");
    if (users[index].id === admin.id) throw new ApiError(409, "self_change", "You can't delete your own account.");
    if (users[index].role === "admin" && otherActiveAdmins(users, id) === 0) {
      throw new ApiError(409, "last_admin", "There must be at least one active admin.");
    }
    return users.splice(index, 1)[0];
  });
  logActivity(request, "user_deleted", admin.username, `Deleted "${removed.username}" (their private folder was kept on the drive)`);
  return json({ ok: true });
});
