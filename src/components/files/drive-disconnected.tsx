"use client";

import { Loader2, Plug, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDrive } from "@/components/app/drive-provider";

export function DriveDisconnected({ message }: { message?: string }) {
  const { refresh, checking, lastChecked } = useDrive();
  return (
    <div role="alert" className="mx-auto mt-10 flex max-w-md flex-col items-center gap-4 rounded-2xl border bg-card p-8 text-center shadow-sm">
      <span className="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <Plug className="size-7" />
      </span>
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight">Drive not connected</h2>
        <p className="text-sm text-muted-foreground">
          {message ?? "HomeDrive can't see the hard drive."} Check that it is plugged into the server and powered on. This page reconnects by itself as soon as the drive is back.
        </p>
      </div>
      <Button onClick={() => void refresh()} disabled={checking} className="h-9">
        {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />} Check again
      </Button>
      {lastChecked ? (
        <p className="text-xs text-muted-foreground">Last checked {new Date(lastChecked).toLocaleTimeString()}</p>
      ) : null}
    </div>
  );
}
