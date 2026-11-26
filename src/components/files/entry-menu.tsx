"use client";

import { CheckSquare, Download, FolderOpen, MoreVertical, Pencil, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Entry, Permissions } from "@/lib/client/types";
import { cn } from "@/lib/utils";

export interface EntryActions {
  open: (entry: Entry) => void;
  download: (entry: Entry) => void;
  rename: (entry: Entry) => void;
  remove: (entry: Entry) => void;
  select: (entry: Entry) => void;
}

export function EntryMenu({
  entry,
  permissions,
  actions,
  className,
}: {
  entry: Entry;
  permissions: Permissions;
  actions: EntryActions;
  className?: string;
}) {
  const isMedia = entry.type === "file" && ["image", "video", "audio"].includes(entry.kind);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${entry.name}`}
            onClick={(e) => e.stopPropagation()}
            className={cn("text-muted-foreground", className)}
          />
        }
      >
        <MoreVertical />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={() => actions.open(entry)}>
          {entry.type === "dir" ? <FolderOpen /> : isMedia ? <Play /> : <Download />}
          {entry.type === "dir" ? "Open" : isMedia ? "View" : "Download"}
        </DropdownMenuItem>
        {entry.type === "file" ? (
          <DropdownMenuItem onClick={() => actions.download(entry)}>
            <Download /> Download
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onClick={() => actions.select(entry)}>
          <CheckSquare /> Select
        </DropdownMenuItem>
        {permissions.write ? (
          <DropdownMenuItem onClick={() => actions.rename(entry)}>
            <Pencil /> Rename
          </DropdownMenuItem>
        ) : null}
        {permissions.delete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => actions.remove(entry)}>
              <Trash2 /> Delete permanently…
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
