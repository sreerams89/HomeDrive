import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/page";
import { ChangePasswordForm } from "@/components/auth/change-password-form";

export const metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <ChangePasswordForm username={user.username} forced={user.mustChangePassword} />;
}
