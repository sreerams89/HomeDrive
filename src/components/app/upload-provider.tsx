"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import type { Space } from "@/lib/client/types";
import { encodePath } from "@/lib/client/format";

export type UploadStatus = "queued" | "uploading" | "done" | "error" | "cancelled";

export interface UploadItem {
  id: number;
  name: string;
  size: number;
  space: Space;
  dir: string[];
  status: UploadStatus;
  loaded: number;
  error?: string;
  savedAs?: string;
}

interface UploadContextValue {
  items: UploadItem[];
  enqueue: (files: File[], space: Space, dir: string[]) => void;
  cancel: (id: number) => void;
  retry: (id: number) => void;
  clearFinished: () => void;
  subscribe: (listener: (event: { space: Space; dir: string[] }) => void) => () => void;
}

const UploadContext = createContext<UploadContextValue | null>(null);

export function useUploads(): UploadContextValue {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error("useUploads must be used inside UploadProvider");
  return ctx;
}

type Action =
  | { type: "add"; items: UploadItem[] }
  | { type: "patch"; id: number; patch: Partial<UploadItem> }
  | { type: "clear" };

function reducer(state: UploadItem[], action: Action): UploadItem[] {
  switch (action.type) {
    case "add":
      return [...state, ...action.items];
    case "patch":
      return state.map((i) => (i.id === action.id ? { ...i, ...action.patch } : i));
    case "clear":
      return state.filter((i) => i.status === "queued" || i.status === "uploading");
  }
}

const MAX_PARALLEL = 2;

export function UploadProvider({ children }: { children: ReactNode }) {
  const [items, dispatch] = useReducer(reducer, []);
  const files = useRef(new Map<number, File>());
  const xhrs = useRef(new Map<number, XMLHttpRequest>());
  const nextId = useRef(1);
  const listeners = useRef(new Set<(event: { space: Space; dir: string[] }) => void>());
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);

  const start = useCallback((item: UploadItem) => {
    const file = files.current.get(item.id);
    if (!file || xhrs.current.has(item.id)) return;
    const xhr = new XMLHttpRequest();
    xhrs.current.set(item.id, xhr);
    const params = new URLSearchParams({
      space: item.space,
      path: item.dir.join("/"),
      name: file.name,
      lastModified: String(file.lastModified || ""),
    });
    xhr.open("PUT", `/api/files/upload?${params.toString()}`);
    let lastTick = 0;
    xhr.upload.onprogress = (e) => {
      const now = Date.now();
      if (now - lastTick < 150 && e.loaded < e.total) return;
      lastTick = now;
      dispatch({ type: "patch", id: item.id, patch: { loaded: e.loaded } });
    };
    const fail = (message: string) => {
      xhrs.current.delete(item.id);
      dispatch({ type: "patch", id: item.id, patch: { status: "error", error: message } });
    };
    xhr.onload = () => {
      xhrs.current.delete(item.id);
      let data: { name?: string; message?: string; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // non-JSON error from a proxy
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        files.current.delete(item.id);
        dispatch({ type: "patch", id: item.id, patch: { status: "done", loaded: item.size, savedAs: data.name } });
        listeners.current.forEach((fn) => fn({ space: item.space, dir: item.dir }));
      } else if (xhr.status === 401) {
        window.location.href = "/login";
      } else {
        fail(data.error === "drive_not_connected" ? "Drive not connected" : (data.message ?? `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => fail("Connection lost. Tap retry.");
    xhr.ontimeout = () => fail("Timed out. Tap retry.");
    xhr.onabort = () => {
      xhrs.current.delete(item.id);
      files.current.delete(item.id);
      dispatch({ type: "patch", id: item.id, patch: { status: "cancelled" } });
    };
    dispatch({ type: "patch", id: item.id, patch: { status: "uploading", loaded: 0, error: undefined } });
    xhr.send(file);
  }, []);

  useEffect(() => {
    const active = items.filter((i) => i.status === "uploading").length;
    const queued = items.filter((i) => i.status === "queued");
    for (const item of queued.slice(0, Math.max(0, MAX_PARALLEL - active))) {
      start(item);
    }
  }, [items, start]);

  const busy = items.some((i) => i.status === "uploading" || i.status === "queued");

  useEffect(() => {
    if (!busy) {
      void wakeLock.current?.release().catch(() => undefined);
      wakeLock.current = null;
      return;
    }
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((lock) => { wakeLock.current = lock; }).catch(() => undefined);
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const enqueue = useCallback((list: File[], space: Space, dir: string[]) => {
    const created: UploadItem[] = list.map((file) => {
      const id = nextId.current++;
      files.current.set(id, file);
      return { id, name: file.name, size: file.size, space, dir, status: "queued", loaded: 0 };
    });
    dispatch({ type: "add", items: created });
  }, []);

  const cancel = useCallback((id: number) => {
    const xhr = xhrs.current.get(id);
    if (xhr) {
      xhr.abort();
      return;
    }
    files.current.delete(id);
    dispatch({ type: "patch", id, patch: { status: "cancelled" } });
  }, []);

  const retry = useCallback((id: number) => {
    if (files.current.has(id)) dispatch({ type: "patch", id, patch: { status: "queued", error: undefined, loaded: 0 } });
  }, []);

  const clearFinished = useCallback(() => dispatch({ type: "clear" }), []);

  const subscribe = useCallback((fn: (event: { space: Space; dir: string[] }) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const value = useMemo(
    () => ({ items, enqueue, cancel, retry, clearFinished, subscribe }),
    [items, enqueue, cancel, retry, clearFinished, subscribe],
  );
  return <UploadContext.Provider value={value}>{children}</UploadContext.Provider>;
}

export function browseHref(space: Space, segments: string[]): string {
  return `/browse/${space}${segments.length ? "/" + encodePath(segments) : ""}`;
}
