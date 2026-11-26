import { redirect } from "next/navigation";
import { AccountPanel } from "@/components/settings/account-panel";
import { getCurrentUser } from "@/lib/auth/page";
import { toPublicUser } from "@/lib/auth/types";

export const metadata = { title: "Account & security" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <AccountPanel user={toPublicUser(user)} />;
}
