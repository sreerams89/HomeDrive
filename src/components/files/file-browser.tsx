"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  ChevronRight,
  Download,
  FolderPlus,
  HardDrive,
  Home,
  LayoutGrid,
  List,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UploadCloud,
  X,
  Image as ImageIcon,
  TriangleAlert,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useDrive } from "@/components/app/drive-provider";
import { browseHref, useUploads } from "@/components/app/upload-provider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiClientError, errorMessage } from "@/lib/client/api";
import { formatBytes, formatDate } from "@/lib/client/format";
import type { Entry, ListResponse, Space } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { DeleteDialog, NameDialog } from "./dialogs";
import { DriveDisconnected } from "./drive-disconnected";
import { EntryMenu, type EntryActions } from "./entry-menu";
import { entryHref, Preview } from "./file-visuals";
import { Viewer } from "./viewer";

const PAGE = 120;
const SPACE_LABEL: Record<Space, string> = { shared: "Shared drive", private: "My private folder" };

type View = "grid" | "list";

export function FileBrowser({ space, path }: { space: Space; path: string[] }) {
  const router = useRouter();
  const { status, reconnects, refresh: refreshDrive } = useDrive();
  const { enqueue, subscribe } = useUploads();

  const [data, setData] = useState<ListResponse | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>("grid");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<Entry | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<Entry[] | null>(null);
  const [dragging, setDragging] = useState(false);

  const photoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const pathKey = path.join("/");

  useEffect(() => {
    const saved = window.localStorage.getItem("homedrive:view");
    if (saved === "list" || saved === "grid") setView(saved);
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams({ space, path: pathKey });
        const res = await api<ListResponse>(`/api/files/list?${params.toString()}`);
        setData(res);
        setError(null);
      } catch (err) {
        if (err instanceof ApiClientError) setError(err);
        else setError(new ApiClientError(0, "error", errorMessage(err)));
      } finally {
        setLoading(false);
      }
    },
    [space, pathKey],
  );

  useEffect(() => {
    void load();
  }, [load, reconnects]);

  useEffect(() => {
    if (status && !status.connected && data) setError(new ApiClientError(503, "drive_not_connected", "Drive not connected"));
  }, [status, data]);

  useEffect(
    () =>
      subscribe((event) => {
        if (event.space === space && event.dir.join("/") === pathKey) void load(true);
      }),
    [subscribe, space, pathKey, load],
  );

  const entries = useMemo(() => {
    const all = data?.entries ?? [];
    const q = filter.trim().toLowerCase();
    return q ? all.filter((e) => e.name.toLowerCase().includes(q)) : all;
  }, [data, filter]);

  const visible = entries.slice(0, limit);
  const mediaEntries = useMemo(() => entries.filter((e) => e.type === "file" && ["image", "video", "audio"].includes(e.kind)), [entries]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (items) => {
        if (items.some((i) => i.isIntersecting)) setLimit((l) => l + PAGE);
      },
      { rootMargin: "600px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible.length, entries.length]);

  const permissions = data?.permissions ?? { write: false, delete: false };
  const readOnly = status?.connected ? status.readOnly : false;
  const canWrite = permissions.write && !readOnly;
  const canDelete = permissions.delete && !readOnly;
  const inSelection = selectMode || selected.size > 0;

  function changeView(next: View) {
    setView(next);
    window.localStorage.setItem("homedrive:view", next);
  }

  function toggle(name: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function clearSelection() {
    setSelected(new Set());
    setSelectMode(false);
  }

  function download(entry: Entry) {
    const a = document.createElement("a");
    a.href = entryHref(space, path, entry.name, "&download=1");
    a.download = entry.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function open(entry: Entry) {
    if (entry.type === "dir") {
      router.push(browseHref(space, [...path, entry.name]));
      return;
    }
    const idx = mediaEntries.findIndex((m) => m.name === entry.name);
    if (idx >= 0) setViewerIndex(idx);
    else download(entry);
  }

  const actions: EntryActions = {
    open,
    download,
    rename: (e) => setRenameTarget(e),
    remove: (e) => setDeleteTargets([e]),
    select: (e) => {
      setSelectMode(true);
      toggle(e.name);
    },
  };

  function onTileClick(entry: Entry) {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (inSelection) toggle(entry.name);
    else open(entry);
  }

  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const pressHandlers = (entry: Entry) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") return;
      const x = e.clientX;
      const y = e.clientY;
      press.current = {
        x,
        y,
        timer: setTimeout(() => {
          suppressClick.current = true;
          setSelectMode(true);
          toggle(entry.name);
          navigator.vibrate?.(15);
        }, 450),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) {
        clearTimeout(p.timer);
        press.current = null;
      }
    },
    onPointerUp: () => {
      if (press.current) clearTimeout(press.current.timer);
      press.current = null;
    },
    onPointerCancel: () => {
      if (press.current) clearTimeout(press.current.timer);
      press.current = null;
    },
    onContextMenu: (e: React.MouseEvent) => {
      if (suppressClick.current) e.preventDefault();
    },
  });

  function pickFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    if (!canWrite) {
      toast.error("This drive is read-only, so uploads are turned off.");
      return;
    }
    enqueue(Array.from(list), space, path);
    toast(`Uploading ${list.length} file${list.length === 1 ? "" : "s"}`);
  }

  async function createFolder(name: string) {
    const res = await api<{ name: string }>("/api/files/mkdir", { body: { space, path: pathKey, name } });
    toast.success(`Created “${res.name}”`);
    await load(true);
  }

  async function rename(name: string) {
    if (!renameTarget) return;
    const res = await api<{ name: string }>("/api/files/rename", {
      body: { space, path: [...path, renameTarget.name].join("/"), name },
    });
    toast.success(`Renamed to “${res.name}”`);
    clearSelection();
    await load(true);
  }

  const selectedEntries = (data?.entries ?? []).filter((e) => selected.has(e.name));
  const single = selectedEntries.length === 1 ? selectedEntries[0] : null;

  if (error?.driveDisconnected) return <DriveDisconnected />;

  const crumbs = (
    <nav aria-label="Folder path" className="-mx-1 flex min-w-0 items-center gap-0.5 overflow-x-auto px-1 py-2 text-sm whitespace-nowrap">
      <Link href="/browse" className="flex items-center gap-1 rounded-md px-1.5 py-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="All locations">
        <Home className="size-4" />
      </Link>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
      <Link
        href={browseHref(space, [])}
        className={cn("rounded-md px-1.5 py-1 hover:bg-muted", path.length === 0 ? "font-semibold" : "text-muted-foreground hover:text-foreground")}
      >
        {SPACE_LABEL[space]}
      </Link>
      {path.map((segment, i) => (
        <span key={`${i}-${segment}`} className="flex items-center gap-0.5">
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
          <Link
            href={browseHref(space, path.slice(0, i + 1))}
            className={cn("max-w-[14rem] truncate rounded-md px-1.5 py-1 hover:bg-muted", i === path.length - 1 ? "font-semibold" : "text-muted-foreground hover:text-foreground")}
          >
            {segment}
          </Link>
        </span>
      ))}
    </nav>
  );

  return (
    <div
      className="relative min-h-[60dvh]"
      onDragOver={(e) => {
        if (canWrite && e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        setDragging(false);
        if (canWrite && e.dataTransfer.files.length) {
          e.preventDefault();
          pickFiles(e.dataTransfer.files);
        }
      }}
    >
      <input ref={photoInput} type="file" multiple accept="image/*,video/*" className="hidden" onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
      <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />

      {crumbs}

      {readOnly ? (
        <div role="status" className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p>
            {status?.connected && status.readOnlyReason === "forced"
              ? "HomeDrive is in read-only mode. You can browse and download, but uploads and deletes are off."
              : "The drive is mounted read-only (often an NTFS drive that wasn't shut down cleanly in Windows). You can browse and download, but uploads and deletes are off."}
          </p>
        </div>
      ) : null}

      {inSelection ? (
        <div className="sticky top-14 z-20 -mx-1 mb-3 flex items-center gap-1 rounded-xl border bg-popover px-2 py-1.5 shadow-sm">
          <Button variant="ghost" size="icon-sm" onClick={clearSelection} aria-label="Cancel selection"><X /></Button>
          <span className="mr-auto text-sm font-medium">{selected.size} selected</span>
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set(entries.map((e) => e.name)))}>All</Button>
          {single?.type === "file" ? (
            <Button variant="ghost" size="sm" onClick={() => download(single)}><Download /> <span className="hidden sm:inline">Download</span></Button>
          ) : null}
          {single && canWrite ? (
            <Button variant="ghost" size="sm" onClick={() => setRenameTarget(single)}><Pencil /> <span className="hidden sm:inline">Rename</span></Button>
          ) : null}
          {canDelete && selectedEntries.length > 0 ? (
            <Button variant="destructive" size="sm" onClick={() => setDeleteTargets(selectedEntries)}><Trash2 /> <span className="hidden sm:inline">Delete</span></Button>
          ) : null}
        </div>
      ) : (
        <div className="mb-3 flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={filter} onChange={(e) => { setFilter(e.target.value); setLimit(PAGE); }} placeholder="Filter this folder" aria-label="Filter this folder" className="h-10 rounded-full bg-card pr-9 pl-9" />
            {filter ? (
              <button type="button" aria-label="Clear filter" onClick={() => setFilter("")} className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted">
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="flex rounded-full border bg-card p-0.5" role="group" aria-label="View">
            <Button variant={view === "grid" ? "secondary" : "ghost"} size="icon-sm" className="rounded-full" onClick={() => changeView("grid")} aria-label="Grid view" aria-pressed={view === "grid"}><LayoutGrid /></Button>
            <Button variant={view === "list" ? "secondary" : "ghost"} size="icon-sm" className="rounded-full" onClick={() => changeView("list")} aria-label="List view" aria-pressed={view === "list"}><List /></Button>
          </div>
          <Button variant="outline" size="icon" className="hidden rounded-full sm:inline-flex" onClick={() => setSelectMode(true)} aria-label="Select items"><CheckSquare /></Button>
          <Button variant="outline" size="icon" className="rounded-full" onClick={() => { void load(true); void refreshDrive(); }} aria-label="Refresh"><RefreshCw /></Button>
          {canWrite ? (
            <div className="hidden items-center gap-2 sm:flex">
              <Button variant="outline" className="h-10 rounded-full px-4" onClick={() => setNewFolderOpen(true)}><FolderPlus /> New folder</Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button className="h-10 rounded-full px-4" />}><Upload /> Upload</DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => photoInput.current?.click()}><ImageIcon /> Photos &amp; videos</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => fileInput.current?.click()}><UploadCloud /> Files</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null}
        </div>
      )}

      {loading && !data ? (
        <div className={view === "grid" ? "grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7" : "space-y-1"} aria-busy="true" aria-label="Loading">
          {Array.from({ length: 14 }).map((_, i) => <Skeleton key={i} className={view === "grid" ? "aspect-square rounded-xl" : "h-14 rounded-xl"} />)}
        </div>
      ) : error ? (
        <ErrorState error={error} path={path} space={space} onRetry={() => void load()} />
      ) : data && data.entries.length === 0 ? (
        <EmptyState canWrite={canWrite} onUpload={() => photoInput.current?.click()} onNewFolder={() => setNewFolderOpen(true)} />
      ) : entries.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Nothing here matches “{filter}”.</p>
      ) : view === "grid" ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7" aria-label="Files and folders">
          {visible.map((entry) => {
            const isSel = selected.has(entry.name);
            return (
              <li key={entry.name} className="group relative">
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`${entry.type === "dir" ? "Folder" : "File"} ${entry.name}`}
                  aria-pressed={inSelection ? isSel : undefined}
                  onClick={() => onTileClick(entry)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTileClick(entry); } }}
                  {...pressHandlers(entry)}
                  className={cn("block w-full cursor-pointer overflow-hidden rounded-xl border bg-card text-left outline-none transition-shadow select-none focus-visible:ring-3 focus-visible:ring-ring/50", isSel && "ring-2 ring-primary")}
                >
                  <Preview entry={entry} space={space} dir={path} className="aspect-square w-full" />
                  <div className="px-2 py-1.5">
                    <p className="truncate text-xs font-medium sm:text-sm" title={entry.name}>{entry.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{entry.type === "dir" ? "Folder" : formatBytes(entry.size)}</p>
                  </div>
                </div>
                {inSelection ? (
                  <span className="pointer-events-none absolute top-1.5 left-1.5 rounded bg-background/90 p-0.5 shadow">
                    <Checkbox checked={isSel} aria-label={`Select ${entry.name}`} tabIndex={-1} />
                  </span>
                ) : (
                  <EntryMenu entry={entry} permissions={{ write: canWrite, delete: canDelete }} actions={actions} className="absolute top-1 right-1 size-7 rounded-full bg-background/85 opacity-100 shadow-sm backdrop-blur hover:bg-background sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100" />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card" aria-label="Files and folders">
          {visible.map((entry) => {
            const isSel = selected.has(entry.name);
            return (
              <li key={entry.name} className={cn("flex items-center gap-3 px-3 py-2", isSel && "bg-primary/10")}>
                {inSelection ? <Checkbox checked={isSel} onCheckedChange={() => toggle(entry.name)} aria-label={`Select ${entry.name}`} /> : null}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onTileClick(entry)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTileClick(entry); } }}
                  {...pressHandlers(entry)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md text-left outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Preview entry={entry} space={space} dir={path} width={96} className="size-11 shrink-0 rounded-lg" iconClassName="size-6" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{entry.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {entry.type === "dir" ? "Folder" : formatBytes(entry.size)} · {formatDate(entry.mtimeMs)}
                    </p>
                  </div>
                </div>
                {!inSelection ? <EntryMenu entry={entry} permissions={{ write: canWrite, delete: canDelete }} actions={actions} /> : null}
              </li>
            );
          })}
        </ul>
      )}

      <div ref={sentinel} className="h-px" aria-hidden />
      {visible.length < entries.length ? (
        <div className="flex justify-center py-4">
          <Button variant="outline" onClick={() => setLimit((l) => l + PAGE)}>Show more ({entries.length - visible.length} left)</Button>
        </div>
      ) : null}
      {data && data.entries.length > 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">
          {data.entries.filter((e) => e.type === "dir").length} folders · {data.entries.filter((e) => e.type === "file").length} files
        </p>
      ) : null}

      {canWrite && !inSelection ? (
        <div className="fixed right-4 bottom-4 z-30 sm:hidden" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon-lg" className="size-14 rounded-2xl shadow-lg" aria-label="Add" />}>
              <Plus className="size-6" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-60">
              <DropdownMenuItem className="py-2.5 text-base" onClick={() => photoInput.current?.click()}><ImageIcon /> Upload photos &amp; videos</DropdownMenuItem>
              <DropdownMenuItem className="py-2.5 text-base" onClick={() => fileInput.current?.click()}><UploadCloud /> Upload files</DropdownMenuItem>
              <DropdownMenuItem className="py-2.5 text-base" onClick={() => setNewFolderOpen(true)}><FolderPlus /> New folder</DropdownMenuItem>
              <DropdownMenuItem className="py-2.5 text-base" onClick={() => setSelectMode(true)}><CheckSquare /> Select items</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}

      {dragging ? (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-primary/10 backdrop-blur-[1px]">
          <div className="rounded-2xl border-2 border-dashed border-primary bg-background/90 px-8 py-6 text-center">
            <UploadCloud className="mx-auto mb-2 size-8 text-primary" />
            <p className="font-medium">Drop to upload to this folder</p>
          </div>
        </div>
      ) : null}

      {viewerIndex !== null ? (
        <Viewer items={mediaEntries} index={viewerIndex} space={space} dir={path} onIndex={setViewerIndex} onClose={() => setViewerIndex(null)} />
      ) : null}

      <NameDialog
        open={newFolderOpen}
        title="New folder"
        description={`It will be created in ${path.length ? `“${path[path.length - 1]}”` : SPACE_LABEL[space]}.`}
        label="Folder name"
        initialValue=""
        confirmLabel="Create"
        onClose={() => setNewFolderOpen(false)}
        onSubmit={createFolder}
      />
      <NameDialog
        open={renameTarget !== null}
        title={renameTarget?.type === "dir" ? "Rename folder" : "Rename file"}
        label="New name"
        initialValue={renameTarget?.name ?? ""}
        confirmLabel="Rename"
        onClose={() => setRenameTarget(null)}
        onSubmit={rename}
      />
      <DeleteDialog
        open={deleteTargets !== null}
        space={space}
        dir={path}
        items={deleteTargets ?? []}
        onClose={() => setDeleteTargets(null)}
        onDeleted={({ deleted, failed }) => {
          if (failed > 0) toast.error(`${failed} item${failed === 1 ? "" : "s"} could not be deleted.`);
          if (deleted > 0) toast.success(`Permanently deleted ${deleted} item${deleted === 1 ? "" : "s"}.`);
          clearSelection();
          void load(true);
          void refreshDrive();
        }}
      />
    </div>
  );
}

function EmptyState({ canWrite, onUpload, onNewFolder }: { canWrite: boolean; onUpload: () => void; onNewFolder: () => void }) {
  return (
    <div className="mx-auto mt-8 flex max-w-sm flex-col items-center gap-4 rounded-2xl border border-dashed bg-card/50 p-10 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary"><HardDrive className="size-7" /></span>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">This folder is empty</h2>
        <p className="text-sm text-muted-foreground">{canWrite ? "Upload photos, videos or files from your phone, or make a folder to organise them." : "Nothing has been added here yet."}</p>
      </div>
      {canWrite ? (
        <div className="flex gap-2">
          <Button onClick={onUpload}><Upload /> Upload</Button>
          <Button variant="outline" onClick={onNewFolder}><FolderPlus /> New folder</Button>
        </div>
      ) : null}
    </div>
  );
}

function ErrorState({ error, path, space, onRetry }: { error: ApiClientError; path: string[]; space: Space; onRetry: () => void }) {
  const missing = error.status === 404;
  return (
    <div role="alert" className="mx-auto mt-8 flex max-w-sm flex-col items-center gap-4 rounded-2xl border bg-card p-8 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive"><TriangleAlert className="size-6" /></span>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{missing ? "That folder isn't there" : "Couldn't open this folder"}</h2>
        <p className="text-sm text-muted-foreground">{missing ? "It may have been renamed or deleted." : error.message}</p>
      </div>
      <div className="flex gap-2">
        {missing && path.length > 0 ? (
          <Link href={browseHref(space, path.slice(0, -1))} className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground">Go up one level</Link>
        ) : null}
        <Button variant="outline" onClick={onRetry}>Try again</Button>
      </div>
    </div>
  );
}
