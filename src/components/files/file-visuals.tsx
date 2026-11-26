"use client";

import { File as FileIcon, FileText, Film, Folder, ImageIcon, Music, Play } from "lucide-react";
import { useState } from "react";
import type { Entry, Space } from "@/lib/client/types";
import { cn } from "@/lib/utils";

export function entryHref(space: Space, dir: string[], name: string, extra = ""): string {
  const params = new URLSearchParams({ space, path: [...dir, name].join("/") });
  return `/api/files/content?${params.toString()}${extra}`;
}

export function thumbHref(space: Space, dir: string[], name: string, width = 320): string {
  const params = new URLSearchParams({ space, path: [...dir, name].join("/"), w: String(width) });
  return `/api/files/thumb?${params.toString()}`;
}

export function EntryIcon({ entry, className }: { entry: Entry; className?: string }) {
  const cls = cn("size-8", className);
  if (entry.type === "dir") return <Folder className={cn(cls, "fill-primary/15 text-primary")} />;
  switch (entry.kind) {
    case "image":
      return <ImageIcon className={cn(cls, "text-emerald-600 dark:text-emerald-400")} />;
    case "video":
      return <Film className={cn(cls, "text-rose-600 dark:text-rose-400")} />;
    case "audio":
      return <Music className={cn(cls, "text-amber-600 dark:text-amber-400")} />;
    case "pdf":
    case "text":
      return <FileText className={cn(cls, "text-sky-600 dark:text-sky-400")} />;
    default:
      return <FileIcon className={cn(cls, "text-muted-foreground")} />;
  }
}

/** Square preview: a thumbnail for images, an icon for everything else. */
export function Preview({
  entry,
  space,
  dir,
  width = 320,
  className,
  iconClassName,
}: {
  entry: Entry;
  space: Space;
  dir: string[];
  width?: number;
  className?: string;
  iconClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const showImage = entry.type === "file" && entry.kind === "image" && !failed;

  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden bg-muted", className)}>
      {showImage ? (
        <>
          {!loaded ? <div className="absolute inset-0 animate-pulse bg-muted-foreground/10" aria-hidden /> : null}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumbHref(space, dir, entry.name, width)}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn("size-full object-cover transition-opacity", loaded ? "opacity-100" : "opacity-0")}
          />
        </>
      ) : entry.type === "file" && entry.kind === "video" ? (
        <div className="flex size-full items-center justify-center bg-gradient-to-br from-slate-700 to-slate-900">
          <span className="flex size-10 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur">
            <Play className="size-5 fill-current" />
          </span>
        </div>
      ) : (
        <EntryIcon entry={entry} className={cn("size-10", iconClassName)} />
      )}
    </div>
  );
}
