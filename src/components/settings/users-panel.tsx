"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Loader2, MoreVertical, Plus, ShieldCheck, Trash2, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/client/format";
import type { PublicUser } from "@/lib/client/types";

export function UsersPanel({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [credential, setCredential] = useState<{ username: string; password: string; created: boolean } | null>(null);
  const [removing, setRemoving] = useState<PublicUser | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ users: PublicUser[] }>("/api/admin/users");
      setUsers(res.users);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function patch(user: PublicUser, body: Record<string, unknown>) {
    try {
      await api(`/api/admin/users/${user.id}`, { method: "PATCH", body });
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function resetPassword(user: PublicUser) {
    try {
      const res = await api<{ temporaryPassword: string }>(`/api/admin/users/${user.id}/reset-password`, { body: {} });
      setCredential({ username: user.username, password: res.temporaryPassword, created: false });
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 py-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">Everyone here signs in with their own username and password. They also need Tailscale on their phone.</p>
        </div>
        <Button onClick={() => setAddOpen(true)} className="shrink-0"><Plus /> Add user</Button>
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {users === null && !error ? <p className="text-sm text-muted-foreground">Loading…</p> : null}

      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {users?.map((user) => {
          const isSelf = user.id === currentUserId;
          return (
            <li key={user.id} className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">{user.username.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {user.username}
                    {isSelf ? <Badge variant="secondary">You</Badge> : null}
                    <Badge variant={user.role === "admin" ? "default" : "outline"}>{user.role === "admin" ? "Admin" : "Member"}</Badge>
                    {user.disabled ? <Badge variant="destructive">Disabled</Badge> : null}
                    {user.mustChangePassword ? <Badge variant="outline">Temporary password</Badge> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Added {formatDate(user.createdAt)}{user.totpEnabled ? " · Two-step on" : ""}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Actions for ${user.username}`} />}><MoreVertical /></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => void resetPassword(user)}><UserCog /> Reset password</DropdownMenuItem>
                    {user.totpEnabled ? (
                      <DropdownMenuItem onClick={async () => {
                        try {
                          const res = await api<{ temporaryPassword: string }>(`/api/admin/users/${user.id}/reset-password`, { body: { disableTotp: true } });
                          setCredential({ username: user.username, password: res.temporaryPassword, created: false });
                          await load();
                        } catch (err) { toast.error(errorMessage(err)); }
                      }}><ShieldCheck /> Reset password &amp; turn off two-step</DropdownMenuItem>
                    ) : null}
                    {!isSelf ? (
                      <>
                        <DropdownMenuItem onClick={() => void patch(user, { disabled: !user.disabled })}>{user.disabled ? "Enable account" : "Disable account"}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => void patch(user, { role: user.role === "admin" ? "member" : "admin" })}>{user.role === "admin" ? "Make member" : "Make admin"}</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => setRemoving(user)}><Trash2 /> Remove user…</DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {user.role === "member" ? (
                <div className="grid gap-2 rounded-xl bg-muted/50 p-3 text-sm sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-3">
                    <span>
                      Can see the shared drive
                      <span className="block text-xs text-muted-foreground">Off means private folder only</span>
                    </span>
                    <Switch checked={user.sharedAccess} onCheckedChange={(v) => void patch(user, { sharedAccess: v })} aria-label={`${user.username} can see the shared drive`} />
                  </label>
                  <label className="flex items-center justify-between gap-3">
                    <span>
                      Can delete shared files
                      <span className="block text-xs text-muted-foreground">Deletes are permanent</span>
                    </span>
                    <Switch checked={user.canDelete} onCheckedChange={(v) => void patch(user, { canDelete: v })} aria-label={`${user.username} can delete shared files`} />
                  </label>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p className="text-xs text-muted-foreground">
        Members always have a private folder only they can see in the app, and they can delete inside it. Removing a user never deletes files; their private folder stays on the drive.
      </p>

      <AddUserDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={(username, password) => {
          setAddOpen(false);
          setCredential({ username, password, created: true });
          void load();
        }}
      />
      <CredentialDialog credential={credential} onClose={() => setCredential(null)} />
      <RemoveDialog
        user={removing}
        onClose={() => setRemoving(null)}
        onRemove={async (user) => {
          try {
            await api(`/api/admin/users/${user.id}`, { method: "DELETE" });
            toast.success(`Removed ${user.username}`);
            setRemoving(null);
            await load();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      />
    </div>
  );
}

function AddUserDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (username: string, password: string) => void }) {
  const [username, setUsername] = useState("");
  const [canDelete, setCanDelete] = useState(false);
  const [sharedAccess, setSharedAccess] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUsername("");
      setCanDelete(false);
      setSharedAccess(true);
      setError(null);
    }
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ user: PublicUser; temporaryPassword: string }>("/api/admin/users", {
        body: { username, canDelete, sharedAccess, role: "member" },
      });
      onCreated(res.user.username, res.temporaryPassword);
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
            <DialogTitle>Add a family member</DialogTitle>
            <DialogDescription>You'll get a temporary password to pass on. They choose their own on first sign-in.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="new-username">Username</Label>
            <Input id="new-username" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} className="h-10" placeholder="e.g. priya" />
          </div>
          <div className="grid gap-3 text-sm">
            <label className="flex items-start gap-2.5">
              <Checkbox checked={sharedAccess} onCheckedChange={(v) => setSharedAccess(v === true)} className="mt-0.5" />
              <span>Can see the shared drive<span className="block text-xs text-muted-foreground">Untick for a private folder only.</span></span>
            </label>
            <label className="flex items-start gap-2.5">
              <Checkbox checked={canDelete} onCheckedChange={(v) => setCanDelete(v === true)} className="mt-0.5" />
              <span>Can permanently delete shared files<span className="block text-xs text-muted-foreground">Off by default. Deletes can't be undone.</span></span>
            </label>
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || username.trim().length < 3}>{busy ? <Loader2 className="animate-spin" /> : null} Add user</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CredentialDialog({ credential, onClose }: { credential: { username: string; password: string; created: boolean } | null; onClose: () => void }) {
  async function copy() {
    if (!credential) return;
    try {
      await navigator.clipboard.writeText(`Username: ${credential.username}\nTemporary password: ${credential.password}`);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy. Select the text instead.");
    }
  }
  return (
    <Dialog open={credential !== null} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{credential?.created ? "User added" : "Password reset"}</DialogTitle>
          <DialogDescription>
            Give these to {credential?.username}. The password is shown only once and must be changed at first sign-in.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-2 rounded-xl bg-muted p-3 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Username</dt><dd className="font-mono select-all">{credential?.username}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Temporary password</dt><dd className="font-mono select-all">{credential?.password}</dd></div>
        </dl>
        <DialogFooter>
          <Button variant="outline" onClick={copy}><Copy /> Copy</Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RemoveDialog({ user, onClose, onRemove }: { user: PublicUser | null; onClose: () => void; onRemove: (user: PublicUser) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={user !== null} onOpenChange={(o) => (!o && !busy ? onClose() : undefined)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove {user?.username}?</DialogTitle>
          <DialogDescription>They will no longer be able to sign in. Their private folder and any files they uploaded stay on the drive.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="destructive" disabled={busy} onClick={async () => { if (!user) return; setBusy(true); await onRemove(user); setBusy(false); }}>
            {busy ? <Loader2 className="animate-spin" /> : null} Remove user
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
