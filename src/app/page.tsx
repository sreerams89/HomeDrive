import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth/page";
import { hasUsers } from "@/lib/auth/users";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : "/browse");
  if (!hasUsers() && config.setupCode) redirect("/setup");
  redirect("/login");
}
