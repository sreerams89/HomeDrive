"use client";

import { AlertCircle, Check, ChevronDown, ChevronUp, Loader2, RotateCcw, UploadCloud, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/client/format";
import { cn } from "@/lib/utils";
import { useUploads } from "./upload-provider";

export function UploadPanel() {
  const { items, cancel, retry, clearFinished } = useUploads();
  const [open, setOpen] = useState(true);
  if (items.length === 0) return null;

  const active = items.filter((i) => i.status === "uploading" || i.status === "queued");
  const failed = items.filter((i) => i.status === "error");
  const done = items.filter((i) => i.status === "done");
  const totalBytes = items.reduce((n, i) => n + (i.status === "cancelled" ? 0 : i.size), 0);
  const loadedBytes = items.reduce(
    (n, i) => n + (i.status === "done" ? i.size : i.status === "cancelled" ? 0 : i.loaded),
    0,
  );
  const percent = totalBytes > 0 ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100)) : 100;

  const title = active.length
    ? `Uploading ${done.length + 1 > items.length ? items.length : done.length + 1} of ${items.length} · ${percent}%`
    : failed.length
      ? `${failed.length} upload${failed.length === 1 ? "" : "s"} failed`
      : `${done.length} upload${done.length === 1 ? "" : "s"} complete`;

  return (
    <section
      aria-label="Uploads"
      className="fixed inset-x-3 right-20 bottom-3 z-40 mx-auto max-w-md overflow-hidden rounded-2xl border bg-popover shadow-xl sm:right-4 sm:left-auto sm:mr-0 sm:w-96"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <header className="flex items-center gap-2 px-3 py-2.5">
        {active.length ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
        ) : failed.length ? (
          <AlertCircle className="size-4 shrink-0 text-destructive" />
        ) : (
          <Check className="size-4 shrink-0 text-emerald-600" />
        )}
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{title}</p>
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen((o) => !o)} aria-label={open ? "Collapse uploads" : "Expand uploads"}>
          {open ? <ChevronDown /> : <ChevronUp />}
        </Button>
        {!active.length ? (
          <Button variant="ghost" size="icon-sm" onClick={clearFinished} aria-label="Dismiss">
            <X />
          </Button>
        ) : null}
      </header>
      <div className="h-1 bg-muted" aria-hidden>
        <div className={cn("h-full transition-[width] duration-200", failed.length && !active.length ? "bg-destructive" : "bg-primary")} style={{ width: `${percent}%` }} />
      </div>
      {open ? (
        <ul className="max-h-56 divide-y overflow-y-auto">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2 px-3 py-2">
              <UploadCloud className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{item.savedAs ?? item.name}</p>
                <p className={cn("truncate text-xs", item.status === "error" ? "text-destructive" : "text-muted-foreground")}>
                  {item.status === "uploading"
                    ? `${formatBytes(item.loaded)} of ${formatBytes(item.size)}`
                    : item.status === "queued"
                      ? "Waiting…"
                      : item.status === "done"
                        ? `Saved · ${formatBytes(item.size)}`
                        : item.status === "cancelled"
                          ? "Cancelled"
                          : item.error}
                </p>
                {item.status === "uploading" ? (
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary" style={{ width: `${item.size ? (item.loaded / item.size) * 100 : 100}%` }} />
                  </div>
                ) : null}
              </div>
              {item.status === "error" ? (
                <Button variant="ghost" size="icon-sm" onClick={() => retry(item.id)} aria-label={`Retry ${item.name}`}>
                  <RotateCcw />
                </Button>
              ) : null}
              {item.status === "uploading" || item.status === "queued" || item.status === "error" ? (
                <Button variant="ghost" size="icon-sm" onClick={() => cancel(item.id)} aria-label={`Cancel ${item.name}`}>
                  <X />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
