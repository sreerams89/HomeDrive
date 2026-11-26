import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { hasUsers } from "@/lib/auth/users";
import { SetupForm } from "@/components/auth/setup-form";

export const metadata = { title: "Set up HomeDrive" };
export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (hasUsers() || !config.setupCode) redirect("/login");
  return <SetupForm />;
}
