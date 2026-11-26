"use client";

import { HardDrive, Plug } from "lucide-react";
import { formatBytes } from "@/lib/client/format";
import { cn } from "@/lib/utils";
import { useDrive } from "./drive-provider";

export function DriveBadge() {
  const { status } = useDrive();
  if (!status) {
    return <div className="h-7 w-24 animate-pulse rounded-full bg-muted" aria-hidden />;
  }
  if (!status.connected) {
    return (
      <div role="status" className="flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">
        <Plug className="size-3.5" /> Drive not connected
      </div>
    );
  }
  const pct = status.totalBytes ? Math.round((status.usedBytes / status.totalBytes) * 100) : 0;
  return (
    <div
      role="status"
      title={`${formatBytes(status.usedBytes)} used of ${formatBytes(status.totalBytes)}${status.readOnly ? " · read-only" : ""}`}
      className="flex items-center gap-2 rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
    >
      <HardDrive className={cn("size-3.5", status.readOnly ? "text-amber-600" : "text-emerald-600")} />
      <span className="hidden sm:inline">{formatBytes(status.freeBytes)} free</span>
      <span className="sm:hidden">{formatBytes(status.freeBytes, 0)}</span>
      <span className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-border sm:block" aria-hidden>
        <span className={cn("block h-full", pct > 90 ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}
