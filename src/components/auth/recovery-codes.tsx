"use client";

import { Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function RecoveryCodes({ codes, username }: { codes: string[]; username?: string }) {
  const text = [
    "HomeDrive recovery codes",
    username ? `Account: ${username}` : "",
    "Each code works once. Use one on the 'Forgot password?' page.",
    "",
    ...codes,
    "",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");

  function download() {
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "homedrive-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Recovery codes copied");
    } catch {
      toast.error("Couldn't copy. Select the codes and copy them by hand.");
    }
  }

  return (
    <div className="space-y-3">
      <ul
        className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/50 p-3 font-mono text-sm tracking-wider"
        aria-label="Recovery codes"
      >
        {codes.map((code) => (
          <li key={code} className="select-all rounded-md bg-background px-2 py-1.5 text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="h-9 flex-1" onClick={copy}>
          <Copy /> Copy
        </Button>
        <Button type="button" variant="outline" className="h-9 flex-1" onClick={download}>
          <Download /> Download
        </Button>
      </div>
    </div>
  );
}
