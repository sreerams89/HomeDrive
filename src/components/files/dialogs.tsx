"use client";

import { Loader2, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/client/api";
import { formatBytes } from "@/lib/client/format";
import type { Entry, Space } from "@/lib/client/types";

export function NameDialog({
  open,
  title,
  description,
  label,
  initialValue,
  confirmLabel,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description?: string;
  label: string;
  initialValue: string;
  confirmLabel: string;
  onClose: () => void;
  onSubmit: (value: string) => Promise<void>;
}) {
  const [value, setValue] = useState(initialValue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setError(null);
      setBusy(false);
    }
  }, [open, initialValue]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value.trim());
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (!o && !busy ? onClose() : undefined)}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="name-input">{label}</Label>
            <Input
              id="name-input"
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onFocus={(e) => {
                const dot = e.currentTarget.value.lastIndexOf(".");
                e.currentTarget.setSelectionRange(0, dot > 0 && initialValue ? dot : e.currentTarget.value.length);
              }}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="h-10"
            />
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !value.trim()}>
              {busy ? <Loader2 className="animate-spin" /> : null} {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface Summary {
  files: number;
  folders: number;
  bytes: number;
  complete: boolean;
}

export function DeleteDialog({
  open,
  space,
  dir,
  items,
  onClose,
  onDeleted,
}: {
  open: boolean;
  space: Space;
  dir: string[];
  items: Entry[];
  onClose: () => void;
  onDeleted: (result: { deleted: number; failed: number }) => void;
}) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const folders = items.filter((i) => i.type === "dir");
  const files = items.filter((i) => i.type === "file");
  const needsTyping = folders.length > 0;
  const single = items.length === 1 ? items[0] : null;
  const typed = confirm.trim();
  const confirmed = !needsTyping || typed === "DELETE" || (single?.type === "dir" && typed === single.name);

  useEffect(() => {
    if (!open) return;
    setConfirm("");
    setError(null);
    setBusy(false);
    setSummary(null);
    if (items.some((i) => i.type === "dir")) {
      const controller = new AbortController();
      api<{ summary: Summary }>("/api/files/summary", {
        body: { space, paths: items.map((i) => [...dir, i.name].join("/")) },
        signal: controller.signal,
      })
        .then((r) => setSummary(r.summary))
        .catch(() => undefined);
      return () => controller.abort();
    }
  }, [open, items, space, dir]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ deleted: string[]; failed: { path: string; message: string }[] }>("/api/files/delete", {
        body: {
          space,
          paths: items.map((i) => [...dir, i.name].join("/")),
          permanent: true,
          confirm: needsTyping ? typed : undefined,
        },
      });
      onDeleted({ deleted: result.deleted.length, failed: result.failed.length });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const what = single
    ? `"${single.name}"`
    : `${items.length} items (${[folders.length ? `${folders.length} folder${folders.length === 1 ? "" : "s"}` : "", files.length ? `${files.length} file${files.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(", ")})`;

  const totalBytes = files.reduce((n, f) => n + f.size, 0) + (summary?.bytes ?? 0);

  return (
    <AlertDialog open={open} onOpenChange={(o) => (!o && !busy ? onClose() : undefined)}>
      <AlertDialogContent className="data-[size=default]:max-w-sm data-[size=default]:sm:max-w-md">
        <AlertDialogHeader className="gap-2">
          <div className="flex items-center gap-2 text-destructive">
            <TriangleAlert className="size-5" />
            <AlertDialogTitle className="text-base">Delete permanently?</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="space-y-2 text-sm">
            <span className="block">
              {what} will be erased from your hard drive and the space freed right away.{" "}
              <strong className="text-foreground">This cannot be undone.</strong>
            </span>
            {folders.length > 0 ? (
              <span className="block rounded-lg bg-muted p-2.5 text-foreground">
                {summary ? (
                  <>
                    Contains <strong>{summary.files.toLocaleString()}</strong> file{summary.files === 1 ? "" : "s"} and{" "}
                    <strong>{Math.max(0, summary.folders - folders.length).toLocaleString()}</strong> subfolder
                    {summary.folders - folders.length === 1 ? "" : "s"}, <strong>{formatBytes(totalBytes)}</strong> in total
                    {summary.complete ? "" : " (at least; the folder is very large)"}.
                  </>
                ) : (
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" /> Counting what's inside…
                  </span>
                )}
              </span>
            ) : totalBytes > 0 ? (
              <span className="block text-muted-foreground">Frees {formatBytes(totalBytes)}.</span>
            ) : null}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {needsTyping ? (
          <div className="grid gap-2">
            <Label htmlFor="confirm-delete" className="text-sm font-normal">
              To confirm, type {single?.type === "dir" ? <strong className="break-all">{single.name}</strong> : null}
              {single?.type === "dir" ? " or " : ""}
              <strong>DELETE</strong>
            </Label>
            <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} className="h-10" />
          </div>
        ) : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

        <AlertDialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy} autoFocus>Cancel</Button>
          <Button variant="destructive" onClick={run} disabled={busy || !confirmed} className="bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90">
            {busy ? <Loader2 className="animate-spin" /> : null} Delete permanently
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
