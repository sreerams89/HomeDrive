import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth/page";
import { hasUsers } from "@/lib/auth/users";
import { LoginForm } from "@/components/auth/login-form";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : "/browse");
  if (!hasUsers() && config.setupCode) redirect("/setup");
  return <LoginForm firstRunWithoutCode={!hasUsers() && !config.setupCode} />;
}
