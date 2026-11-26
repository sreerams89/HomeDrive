"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/client/api";
import type { DriveStatus, DriveStatusResponse } from "@/lib/client/types";

interface DriveContextValue {
  status: DriveStatus | null;
  access: DriveStatusResponse["access"] | null;
  checking: boolean;
  lastChecked: number | null;
  reconnects: number;
  refresh: () => Promise<void>;
}

const DriveContext = createContext<DriveContextValue | null>(null);

export function useDrive(): DriveContextValue {
  const ctx = useContext(DriveContext);
  if (!ctx) throw new Error("useDrive must be used inside DriveProvider");
  return ctx;
}

export function DriveProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<DriveStatus | null>(null);
  const [access, setAccess] = useState<DriveStatusResponse["access"] | null>(null);
  const [checking, setChecking] = useState(false);
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const [reconnects, setReconnects] = useState(0);
  const wasConnected = useRef<boolean | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  const again = useRef<() => void>(() => {});

  const refresh = useCallback(async () => {
    const schedule = () => {
      if (!alive.current) return;
      if (timer.current) clearTimeout(timer.current);
      const delay = wasConnected.current === false ? 4000 : 10000;
      timer.current = setTimeout(() => again.current(), delay);
    };
    setChecking(true);
    try {
      const res = await api<DriveStatusResponse>("/api/drive/status?fresh=1");
      setStatus(res.status);
      setAccess(res.access);
      setLastChecked(Date.now());
      if (wasConnected.current === false && res.status.connected) setReconnects((n) => n + 1);
      wasConnected.current = res.status.connected;
    } catch {
      // Keep the last known status; the next poll will try again.
    } finally {
      setChecking(false);
      schedule();
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    again.current = () => void refresh();
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onOnline = () => void refresh();
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const value = useMemo(
    () => ({ status, access, checking, lastChecked, reconnects, refresh }),
    [status, access, checking, lastChecked, reconnects, refresh],
  );
  return <DriveContext.Provider value={value}>{children}</DriveContext.Provider>;
}
