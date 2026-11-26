import { ApiError, authenticate, json, logActivity, readJson, requireAdmin, route, str } from "@/lib/http/api";
import { hashPassword, passwordProblem, randomTempPassword } from "@/lib/auth/password";
import { toPublicUser } from "@/lib/auth/types";
import { listUsers, mutateUsers, newUserRecord, normalizeUsername, usernameProblem } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const { user } = authenticate(request);
  requireAdmin(user);
  return json({ users: listUsers().map(toPublicUser) });
});

export const POST = route(async (request) => {
  const { user: admin } = authenticate(request);
  requireAdmin(admin);
  const body = await readJson(request);
  const username = normalizeUsername(str(body, "username", { max: 64 }));
  const problem = usernameProblem(username);
  if (problem) throw new ApiError(400, "invalid_username", problem);

  const supplied = str(body, "password", { max: 300, optional: true });
  const password = supplied || randomTempPassword();
  if (supplied) {
    const pw = passwordProblem(supplied, username);
    if (pw) throw new ApiError(400, "weak_password", pw);
  }
  const role = body.role === "admin" ? "admin" : "member";
  const passwordHash = await hashPassword(password);

  const created = await mutateUsers((users) => {
    if (users.some((u) => u.username === username)) {
      throw new ApiError(409, "exists", "That username is already taken.");
    }
    const record = newUserRecord({
      username,
      passwordHash,
      role,
      mustChangePassword: true,
      canDelete: body.canDelete === true,
      sharedAccess: body.sharedAccess !== false,
      recoveryCodes: [],
    });
    users.push(record);
    return record;
  });
  logActivity(request, "user_created", admin.username, `Created ${role} "${username}"`);
  return json({ user: toPublicUser(created), temporaryPassword: password }, { status: 201 });
});
