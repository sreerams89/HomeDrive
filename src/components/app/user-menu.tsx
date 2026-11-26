"use client";

import { useRouter } from "next/navigation";
import { LogOut, Monitor, Moon, Settings, Sun, Users } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/client/api";

export function UserMenu({ username, role }: { username: string; role: "admin" | "member" }) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  async function signOut() {
    try {
      await api("/api/auth/logout", { method: "POST", body: {} });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  const next = theme === "dark" ? "light" : theme === "light" ? "system" : "dark";
  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" className="rounded-full bg-primary/10 text-sm font-semibold text-primary" aria-label="Account menu" />
        }
      >
        {username.slice(0, 1).toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 py-1.5">
            <span className="text-sm font-medium text-foreground">{username}</span>
            <span className="text-xs">{role === "admin" ? "Admin" : "Member"}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/settings" />}>
          <Settings /> Account &amp; security
        </DropdownMenuItem>
        {role === "admin" ? (
          <DropdownMenuItem render={<Link href="/settings/users" />}>
            <Users /> Manage users
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem closeOnClick={false} onClick={() => setTheme(next)}>
          <ThemeIcon /> Theme: {theme === "system" || !theme ? "Auto" : theme === "dark" ? "Dark" : "Light"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={signOut}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
