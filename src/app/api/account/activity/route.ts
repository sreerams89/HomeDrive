import { authenticate, json, route } from "@/lib/http/api";
import { recentActivity } from "@/lib/auth/activity";

export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const { user } = authenticate(request);
  return json({ events: await recentActivity({ username: user.username, limit: 40 }) });
});
