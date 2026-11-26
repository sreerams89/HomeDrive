import { redirect } from "next/navigation";
import { UsersPanel } from "@/components/settings/users-panel";
import { getCurrentUser } from "@/lib/auth/page";

export const metadata = { title: "Users" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/settings");
  return <UsersPanel currentUserId={user.id} />;
}
