"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/client/api";
import { AuthShell } from "./auth-shell";
import { PasswordInput } from "./password-input";

interface LoginResult {
  ok: boolean;
  needTotp?: boolean;
  ticket?: string;
  mustChangePassword?: boolean;
}

export function LoginForm({ firstRunWithoutCode }: { firstRunWithoutCode: boolean }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function finish(result: LoginResult) {
    router.replace(result.mustChangePassword ? "/change-password" : "/browse");
    router.refresh();
  }

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api<LoginResult>("/api/auth/login", { body: { username, password } });
      if (result.needTotp && result.ticket) {
        setTicket(result.ticket);
      } else {
        finish(result);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    setBusy(true);
    setError(null);
    try {
      finish(await api<LoginResult>("/api/auth/login/totp", { body: { ticket, code } }));
    } catch (err) {
      setError(errorMessage(err));
      if ((err as { code?: string }).code === "ticket_expired") {
        setTicket(null);
        setCode("");
      }
    } finally {
      setBusy(false);
    }
  }

  if (ticket) {
    return (
      <AuthShell
        title="Two-step check"
        description="Enter the 6-digit code from your authenticator app, or one of your recovery codes."
        footer={
          <button type="button" className="underline-offset-4 hover:underline" onClick={() => { setTicket(null); setCode(""); setError(null); }}>
            Back to sign in
          </button>
        }
      >
        <form onSubmit={submitCode} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="code">Code</Label>
            <Input id="code" inputMode="text" autoComplete="one-time-code" autoFocus required value={code} onChange={(e) => setCode(e.target.value)} className="h-11 text-center font-mono text-lg tracking-widest" placeholder="123 456" />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="h-10 w-full" disabled={busy || code.trim().length < 6}>
            {busy ? <Loader2 className="animate-spin" /> : null} Verify
          </Button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="HomeDrive"
      description="Sign in to your drive."
      footer={<Link href="/forgot" className="underline-offset-4 hover:underline">Forgot password?</Link>}
    >
      {firstRunWithoutCode ? (
        <p className="mb-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          No account exists yet and no setup code is configured. Set <code className="font-mono">HOMEDRIVE_SETUP_CODE</code> on the server and restart, then open this page again.
        </p>
      ) : null}
      <form onSubmit={submitPassword} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="username">Username</Label>
          <Input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoFocus value={username} onChange={(e) => setUsername(e.target.value)} className="h-10" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput id="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="h-10 w-full" disabled={busy || !username || !password}>
          {busy ? <Loader2 className="animate-spin" /> : null} Sign in
        </Button>
      </form>
    </AuthShell>
  );
}
