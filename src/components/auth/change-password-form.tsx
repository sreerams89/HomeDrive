"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/client/api";
import { AuthShell } from "./auth-shell";
import { PasswordInput } from "./password-input";
import { RecoveryCodes } from "./recovery-codes";

export function ChangePasswordForm({ username, forced }: { username: string; forced: boolean }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);

  function done() {
    router.replace("/browse");
    router.refresh();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (next !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ recoveryCodes: string[] | null }>("/api/account/password", { body: { current, next } });
      if (result.recoveryCodes) setCodes(result.recoveryCodes);
      else done();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (codes) {
    return (
      <AuthShell title="Save your recovery codes" description="If you forget your password, one of these codes lets you reset it. Each works once.">
        <div className="space-y-4">
          <RecoveryCodes codes={codes} username={username} />
          <div className="flex items-start gap-2">
            <Checkbox id="saved" checked={saved} onCheckedChange={(v) => setSaved(v === true)} className="mt-0.5" />
            <Label htmlFor="saved" className="text-sm leading-snug font-normal">I saved these codes somewhere safe.</Label>
          </div>
          <Button className="h-10 w-full" disabled={!saved} onClick={done}>Continue</Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={forced ? "Choose your own password" : "Change password"}
      description={forced ? "You signed in with a temporary password. Pick a new one to continue." : "You'll stay signed in on this device; other devices are signed out."}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="current">{forced ? "Temporary password" : "Current password"}</Label>
          <PasswordInput id="current" autoComplete="current-password" required autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="next">New password</Label>
          <PasswordInput id="next" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
          <p className="text-xs text-muted-foreground">At least 10 characters.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Repeat new password</Label>
          <PasswordInput id="confirm" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="h-10 w-full" disabled={busy || !current || !next}>
          {busy ? <Loader2 className="animate-spin" /> : null} Save new password
        </Button>
      </form>
    </AuthShell>
  );
}
