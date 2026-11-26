"use client";

import Link from "next/link";
import { ChevronRight, FolderLock, HardDrive } from "lucide-react";
import { useDrive } from "@/components/app/drive-provider";
import { formatBytes } from "@/lib/client/format";
import { cn } from "@/lib/utils";
import { DriveDisconnected } from "./drive-disconnected";

export function SpaceHome({ noSharedAccess = false }: { noSharedAccess?: boolean }) {
  const { status, access } = useDrive();
  if (status && !status.connected) return <DriveDisconnected message={status.message} />;
  const sharedAllowed = access ? access.shared : !noSharedAccess;
  const pct = status?.connected && status.totalBytes ? Math.round((status.usedBytes / status.totalBytes) * 100) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your drive</h1>
        <p className="text-sm text-muted-foreground">Choose where to look.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Space
          href="/browse/shared"
          icon={<HardDrive className="size-6" />}
          title="Shared drive"
          description={sharedAllowed ? "Everything on the hard disk. Visible to everyone with access." : "Your admin hasn't given you access to the shared drive."}
          disabled={!sharedAllowed}
        />
        <Space
          href="/browse/private"
          icon={<FolderLock className="size-6" />}
          title="My private folder"
          description="Only you can see what's in here."
        />
      </div>

      {status?.connected ? (
        <section className="rounded-2xl border bg-card p-4" aria-label="Storage">
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span className="font-medium">Storage</span>
            <span className="text-muted-foreground">{formatBytes(status.freeBytes)} free of {formatBytes(status.totalBytes)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Disk used">
            <div className={cn("h-full rounded-full", pct > 90 ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {pct}% used{status.fsType ? ` · ${status.fsType}` : ""}{status.readOnly ? " · read-only" : ""}
          </p>
        </section>
      ) : null}
    </div>
  );
}

function Space({ href, icon, title, description, disabled }: { href: string; icon: React.ReactNode; title: string; description: string; disabled?: boolean }) {
  const body = (
    <>
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
      {!disabled ? <ChevronRight className="size-5 shrink-0 text-muted-foreground" /> : null}
    </>
  );
  if (disabled) return <div className="flex items-center gap-4 rounded-2xl border bg-card p-4 opacity-60">{body}</div>;
  return (
    <Link href={href} className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
      {body}
    </Link>
  );
}
