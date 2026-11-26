"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import { AuthShell } from "./auth-shell";
import { PasswordInput } from "./password-input";

export function ForgotForm() {
  const router = useRouter();
  const [method, setMethod] = useState<"recovery" | "totp">("recovery");
  const [username, setUsername] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ recoveryCodesLeft: number }>("/api/auth/forgot", {
        body: { username, method, code, newPassword: password },
      });
      toast.success(
        method === "recovery"
          ? `Password changed. ${result.recoveryCodesLeft} recovery code${result.recoveryCodesLeft === 1 ? "" : "s"} left.`
          : "Password changed.",
      );
      router.replace("/login");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      description="Prove it's you with a recovery code or your authenticator app."
      footer={<Link href="/login" className="underline-offset-4 hover:underline">Back to sign in</Link>}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm" role="tablist" aria-label="Verification method">
          {(["recovery", "totp"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={method === m}
              onClick={() => { setMethod(m); setCode(""); }}
              className={cn("rounded-md px-2 py-1.5 font-medium transition-colors", method === m ? "bg-background shadow-sm" : "text-muted-foreground")}
            >
              {m === "recovery" ? "Recovery code" : "Authenticator"}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          <Label htmlFor="username">Username</Label>
          <Input id="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} className="h-10" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="code">{method === "recovery" ? "One recovery code" : "6-digit code"}</Label>
          <Input id="code" required autoComplete="one-time-code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} className="h-10 font-mono tracking-wider" placeholder={method === "recovery" ? "XXXXX-XXXXX" : "123456"} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <PasswordInput id="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Repeat new password</Label>
          <PasswordInput id="confirm" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="h-10 w-full" disabled={busy || !username || !code || !password}>
          {busy ? <Loader2 className="animate-spin" /> : null} Reset password
        </Button>
      </form>
    </AuthShell>
  );
}
