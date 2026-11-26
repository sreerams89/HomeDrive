"use client";

import { ChevronLeft, ChevronRight, Download, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Entry, Space } from "@/lib/client/types";
import { entryHref } from "./file-visuals";

export function Viewer({
  items,
  index,
  space,
  dir,
  onIndex,
  onClose,
}: {
  items: Entry[];
  index: number;
  space: Space;
  dir: string[];
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const entry = items[index];
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const go = useCallback(
    (delta: number) => {
      const next = index + delta;
      if (next >= 0 && next < items.length) onIndex(next);
    },
    [index, items.length, onIndex],
  );

  useEffect(() => {
    setFailed(false);
    setLoading(true);
  }, [entry?.name]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [go, onClose]);

  if (!entry) return null;
  const src = entryHref(space, dir, entry.name);
  const downloadHref = entryHref(space, dir, entry.name, "&download=1");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={entry.name}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
      onTouchStart={(e) => {
        const t = e.touches[0];
        touchStart.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start || (e.target as HTMLElement).closest("video,audio")) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
      }}
    >
      <header className="flex items-center gap-2 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <Button ref={closeRef} variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="text-white hover:bg-white/15 hover:text-white">
          <X />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{entry.name}</p>
          <p className="text-xs text-white/60">{index + 1} of {items.length}</p>
        </div>
        <a
          href={downloadHref}
          download={entry.name}
          aria-label={`Download ${entry.name}`}
          className="inline-flex size-8 items-center justify-center rounded-lg text-white hover:bg-white/15"
        >
          <Download className="size-4" />
        </a>
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {index > 0 ? (
          <button type="button" onClick={() => go(-1)} aria-label="Previous" className="absolute left-2 z-10 hidden size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 sm:flex">
            <ChevronLeft />
          </button>
        ) : null}
        {index < items.length - 1 ? (
          <button type="button" onClick={() => go(1)} aria-label="Next" className="absolute right-2 z-10 hidden size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 sm:flex">
            <ChevronRight />
          </button>
        ) : null}

        {failed ? (
          <div className="max-w-sm space-y-3 text-center">
            <p className="text-sm text-white/80">
              {entry.kind === "video" || entry.kind === "audio"
                ? "Your browser can't play this format. You can still download it."
                : "This file can't be shown here. You can still download it."}
            </p>
            <a href={downloadHref} download={entry.name} className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-black">
              <Download className="size-4" /> Download
            </a>
          </div>
        ) : (
          <>
            {loading && entry.kind === "image" ? <Loader2 className="absolute size-6 animate-spin text-white/70" /> : null}
            {entry.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={entry.name} src={src} alt={entry.name} onLoad={() => setLoading(false)} onError={() => setFailed(true)} className="max-h-full max-w-full object-contain" draggable={false} />
            ) : entry.kind === "video" ? (
              <video key={entry.name} src={src} controls playsInline autoPlay preload="metadata" onError={() => setFailed(true)} className="max-h-full max-w-full rounded-md bg-black" />
            ) : (
              <audio key={entry.name} src={src} controls autoPlay onError={() => setFailed(true)} className="w-full max-w-md" />
            )}
          </>
        )}
      </div>
    </div>
  );
}
