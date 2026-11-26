"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { KeyRound, Loader2, LogOut, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { PasswordInput } from "@/components/auth/password-input";
import { RecoveryCodes } from "@/components/auth/recovery-codes";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime } from "@/lib/client/format";
import type { ActivityEvent, PublicUser } from "@/lib/client/types";

const EVENT_LABEL: Record<string, string> = {
  setup: "Account created",
  login: "Signed in",
  login_failed: "Failed sign-in attempt",
  logout: "Signed out",
  logout_all: "Signed out of all devices",
  password_changed: "Password changed",
  password_reset_recovery: "Password reset with a recovery method",
  password_reset_admin: "Password reset by the admin",
  recovery_codes_regenerated: "New recovery codes created",
  totp_enabled: "Two-step login turned on",
  totp_disabled: "Two-step login turned off",
  user_created: "User added",
  user_updated: "User updated",
  user_deleted: "User removed",
  delete_files: "Files deleted permanently",
  emergency_reset: "Emergency reset from the server",
};

export function AccountPanel({ user: initial }: { user: PublicUser }) {
  const router = useRouter();
  const [user, setUser] = useState(initial);
  const [codesOpen, setCodesOpen] = useState(false);
  const [totpOpen, setTotpOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshUser = useCallback(async () => {
    const res = await api<{ user: PublicUser }>("/api/auth/me");
    setUser(res.user);
  }, []);

  const loadEvents = useCallback(async () => {
    try {
      const res = await api<{ events: ActivityEvent[] }>("/api/account/activity");
      setEvents(res.events);
    } catch {
      setEvents([]);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  async function logoutAll() {
    setBusy(true);
    try {
      await api("/api/account/logout-all", { body: {} });
      toast.success("Signed out everywhere else. You're still signed in here.");
      void loadEvents();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 py-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Account &amp; security</h1>
        <p className="text-sm text-muted-foreground">
          Signed in as <strong className="text-foreground">{user.username}</strong> · {user.role === "admin" ? "Admin" : "Member"}
        </p>
      </div>

      <Section icon={<KeyRound />} title="Password" description="Change it any time. Other devices are signed out when you do.">
        <Link href="/change-password" className="inline-flex h-9 items-center rounded-lg border bg-background px-3 text-sm font-medium hover:bg-muted">Change password</Link>
      </Section>

      <Section
        icon={<ShieldCheck />}
        title="Recovery codes"
        description={`If you forget your password, a recovery code resets it. You have ${user.recoveryCodesLeft} unused code${user.recoveryCodesLeft === 1 ? "" : "s"}.`}
      >
        <Button variant="outline" onClick={() => setCodesOpen(true)}>Create new recovery codes</Button>
        {user.recoveryCodesLeft <= 2 ? <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">You're running low. Create a fresh set and save it.</p> : null}
      </Section>

      <Section
        icon={<Smartphone />}
        title="Two-step login"
        description={user.totpEnabled ? "On. After your password you'll enter a 6-digit code from your authenticator app." : "Optional. Adds a 6-digit code from an authenticator app (Google Authenticator, Aegis, Microsoft Authenticator, 1Password…)."}
      >
        {user.totpEnabled ? (
          <Button variant="outline" onClick={() => setDisableOpen(true)}>Turn off two-step login</Button>
        ) : (
          <Button onClick={() => setTotpOpen(true)}>Turn on two-step login</Button>
        )}
      </Section>

      <Section icon={<LogOut />} title="Devices" description="Sign out of HomeDrive on every other phone and computer.">
        <Button variant="outline" onClick={logoutAll} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : null} Sign out other devices
        </Button>
      </Section>

      <section className="rounded-2xl border bg-card p-4 sm:p-5" aria-label="Recent activity">
        <h2 className="mb-3 font-semibold">Recent activity</h2>
        {events === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {events.slice(0, 15).map((e, i) => (
              <li key={`${e.ts}-${i}`} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:justify-between">
                <span className={e.type === "login_failed" ? "text-destructive" : undefined}>
                  {EVENT_LABEL[e.type] ?? e.type}
                  {e.type === "delete_files" && e.detail ? <span className="text-muted-foreground"> · {e.detail}</span> : null}
                </span>
                <span className="text-xs text-muted-foreground">{e.device} · {formatDateTime(e.ts)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <RecoveryDialog open={codesOpen} username={user.username} onClose={() => { setCodesOpen(false); void refreshUser(); void loadEvents(); }} />
      <TotpSetupDialog open={totpOpen} onClose={() => setTotpOpen(false)} onDone={() => { setTotpOpen(false); void refreshUser(); void loadEvents(); toast.success("Two-step login is on."); }} />
      <PasswordConfirmDialog
        open={disableOpen}
        title="Turn off two-step login?"
        description="Enter your password to confirm."
        confirmLabel="Turn off"
        onClose={() => setDisableOpen(false)}
        onConfirm={async (password) => {
          await api("/api/account/totp/disable", { body: { password } });
          setDisableOpen(false);
          await refreshUser();
          void loadEvents();
          toast.success("Two-step login is off.");
          router.refresh();
        }}
      />
    </div>
  );
}

function Section({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="flex gap-4 rounded-2xl border bg-card p-4 sm:p-5">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-5">{icon}</span>
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <div>{children}</div>
      </div>
    </section>
  );
}

function PasswordConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setPassword("");
      setError(null);
    }
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm(password);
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
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="confirm-password">Your password</Label>
            <PasswordInput id="confirm-password" autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !password}>{busy ? <Loader2 className="animate-spin" /> : null} {confirmLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RecoveryDialog({ open, username, onClose }: { open: boolean; username: string; onClose: () => void }) {
  const [codes, setCodes] = useState<string[] | null>(null);
  useEffect(() => {
    if (open) setCodes(null);
  }, [open]);

  if (codes) {
    return (
      <Dialog open={open} onOpenChange={(o) => (!o ? onClose() : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Your new recovery codes</DialogTitle>
            <DialogDescription>Save these now. The old codes no longer work, and these won't be shown again.</DialogDescription>
          </DialogHeader>
          <RecoveryCodes codes={codes} username={username} />
          <DialogFooter><Button onClick={onClose}>I've saved them</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <PasswordConfirmDialog
      open={open}
      title="Create new recovery codes?"
      description="This replaces all your current codes. Enter your password to continue."
      confirmLabel="Create codes"
      onClose={onClose}
      onConfirm={async (password) => {
        const res = await api<{ recoveryCodes: string[] }>("/api/account/recovery-codes", { body: { password } });
        setCodes(res.recoveryCodes);
      }}
    />
  );
}

function TotpSetupDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string; pending: string } | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSetup(null);
      setPassword("");
      setCode("");
      setError(null);
    }
  }, [open]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setSetup(await api<{ secret: string; qr: string; pending: string }>("/api/account/totp/start", { body: { password } }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function enable(e: React.FormEvent) {
    e.preventDefault();
    if (!setup) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/account/totp/enable", { body: { pending: setup.pending, code } });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (!o && !busy ? onClose() : undefined)}>
      <DialogContent>
        {!setup ? (
          <form onSubmit={start} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Turn on two-step login</DialogTitle>
              <DialogDescription>First, confirm it's you with your password.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="totp-password">Your password</Label>
              <PasswordInput id="totp-password" autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={busy || !password}>{busy ? <Loader2 className="animate-spin" /> : null} Continue</Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={enable} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Scan with your authenticator app</DialogTitle>
              <DialogDescription>Scan the code, or type the key by hand. Then enter the 6-digit code it shows.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={setup.qr} alt="QR code for your authenticator app" width={176} height={176} className="rounded-lg border bg-white p-1" />
              <code className="rounded bg-muted px-2 py-1 text-xs tracking-wider break-all select-all">{setup.secret}</code>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="totp-code">6-digit code</Label>
              <Input id="totp-code" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value)} className="h-10 text-center font-mono text-lg tracking-widest" placeholder="123456" />
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
              <Button type="submit" disabled={busy || code.replace(/\s/g, "").length !== 6}>{busy ? <Loader2 className="animate-spin" /> : null} Turn on</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
