import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/page";
import { AppShell } from "@/components/app/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  return (
    <AppShell username={user.username} role={user.role}>
      {children}
    </AppShell>
  );
}
