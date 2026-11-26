"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/client/api";
import { AuthShell } from "./auth-shell";
import { PasswordInput } from "./password-input";
import { RecoveryCodes } from "./recovery-codes";

export function SetupForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ recoveryCodes: string[] }>("/api/setup", { body: { code, username, password } });
      setCodes(result.recoveryCodes);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (codes) {
    return (
      <AuthShell title="Save your recovery codes" description="If you ever forget your password, one of these codes lets you reset it. There is no email recovery.">
        <div className="space-y-4">
          <RecoveryCodes codes={codes} username={username} />
          <div className="flex items-start gap-2">
            <Checkbox id="saved" checked={saved} onCheckedChange={(v) => setSaved(v === true)} className="mt-0.5" />
            <Label htmlFor="saved" className="text-sm leading-snug font-normal">
              I saved these codes somewhere safe (screenshot, download or paper).
            </Label>
          </div>
          <Button className="h-10 w-full" disabled={!saved} onClick={() => { router.replace("/browse"); router.refresh(); }}>
            Continue to HomeDrive
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Welcome to HomeDrive" description="Create the admin account. This page disappears once it's done.">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="code">Setup code</Label>
          <Input id="code" required autoFocus autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} className="h-10 font-mono tracking-wider" placeholder="From the install script" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="username">Choose a username</Label>
          <Input id="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={username} onChange={(e) => setUsername(e.target.value)} className="h-10" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Choose a password</Label>
          <PasswordInput id="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">At least 10 characters. A few random words works well.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Repeat the password</Label>
          <PasswordInput id="confirm" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="h-10 w-full" disabled={busy || !code || !username || !password}>
          {busy ? <Loader2 className="animate-spin" /> : null} Create admin account
        </Button>
      </form>
    </AuthShell>
  );
}
