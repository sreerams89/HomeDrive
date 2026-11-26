export interface MountEntry {
  mountPoint: string;
  root: string;
  fsType: string;
  source: string;
  mountOptions: string[];
  superOptions: string[];
}

function unescapeMountPath(value: string): string {
  return value.replace(/\\([0-7]{3})/g, (_, oct: string) =>
    String.fromCharCode(parseInt(oct, 8)),
  );
}

export function parseMountInfo(text: string): MountEntry[] {
  const entries: MountEntry[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const parts = line.split(" ");
    const sep = parts.indexOf("-");
    if (parts.length < 10 || sep < 6) continue;
    entries.push({
      root: unescapeMountPath(parts[3]),
      mountPoint: unescapeMountPath(parts[4]),
      mountOptions: parts[5].split(","),
      fsType: parts[sep + 1] ?? "",
      source: parts[sep + 2] ?? "",
      superOptions: (parts[sep + 3] ?? "").split(","),
    });
  }
  return entries;
}

export function findMountFor(
  entries: MountEntry[],
  dir: string,
): MountEntry | undefined {
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].mountPoint === dir) return entries[i];
  }
  return undefined;
}

const NON_DISK_FS = new Set([
  "overlay",
  "tmpfs",
  "autofs",
  "proc",
  "sysfs",
  "devtmpfs",
  "devpts",
  "cgroup",
  "cgroup2",
  "squashfs",
  "ramfs",
]);

export type MountAssessment =
  | { ok: true; readOnly: boolean; fsType: string }
  | { ok: false; reason: "not_mounted" | "pending_automount" };

/**
 * A real drive is mounted as a whole filesystem (root "/"; btrfs subvolumes
 * are the one exception). A plain folder on the server's own disk that is
 * bind-mounted into the container shows up with a non-"/" root instead, which
 * is how an unplugged drive is told apart from a connected one.
 */
export function assessMount(entry: MountEntry | undefined): MountAssessment {
  if (!entry) return { ok: false, reason: "not_mounted" };
  if (entry.fsType === "autofs") return { ok: false, reason: "pending_automount" };
  if (NON_DISK_FS.has(entry.fsType)) return { ok: false, reason: "not_mounted" };
  if (entry.root !== "/" && entry.fsType !== "btrfs") {
    return { ok: false, reason: "not_mounted" };
  }
  const readOnly =
    entry.mountOptions.includes("ro") || entry.superOptions.includes("ro");
  return { ok: true, readOnly, fsType: entry.fsType };
}
