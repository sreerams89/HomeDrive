import { authenticate, json, requireAdmin, route } from "@/lib/http/api";
import { recentActivity } from "@/lib/auth/activity";

export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const { user } = authenticate(request);
  requireAdmin(user);
  return json({ events: await recentActivity({ limit: 100 }) });
});
