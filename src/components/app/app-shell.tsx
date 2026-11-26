"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { DriveBadge } from "./drive-badge";
import { DriveProvider } from "./drive-provider";
import { UploadPanel } from "./upload-panel";
import { UploadProvider } from "./upload-provider";
import { UserMenu } from "./user-menu";

export function AppShell({ username, role, children }: { username: string; role: "admin" | "member"; children: ReactNode }) {
  return (
    <DriveProvider>
      <UploadProvider>
        <div className="flex min-h-dvh flex-col">
          <header className="sticky top-0 z-30 border-b bg-background/85 pt-safe backdrop-blur supports-backdrop-filter:bg-background/70">
            <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-3 sm:px-5">
              <Link href="/browse" className="flex items-center gap-2 font-semibold tracking-tight">
                <Image src="/icon-192.png" alt="" width={28} height={28} className="rounded-lg" unoptimized />
                <span className="hidden sm:inline">HomeDrive</span>
              </Link>
              <div className="ml-auto flex items-center gap-2">
                <DriveBadge />
                <UserMenu username={username} role={role} />
              </div>
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-3 pb-28 sm:px-5">{children}</main>
          <UploadPanel />
        </div>
      </UploadProvider>
    </DriveProvider>
  );
}
