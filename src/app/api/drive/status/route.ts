import { authenticate, json, route } from "@/lib/http/api";
import { canAccessSpace, canDeleteIn } from "@/lib/drive/paths";
import { getDriveStatus } from "@/lib/drive/status";

export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const { user } = authenticate(request, { allowMustChange: true });
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  const status = await getDriveStatus({ fresh });
  return json({
    status,
    access: {
      shared: canAccessSpace(user, "shared"),
      canDeleteShared: canDeleteIn(user, "shared"),
    },
  });
});
