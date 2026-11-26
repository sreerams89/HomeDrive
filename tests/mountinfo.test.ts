import { describe, expect, it } from "vitest";
import { assessMount, findMountFor, parseMountInfo } from "@/lib/drive/mountinfo";

const SAMPLE = [
  "22 1 259:2 / / rw,relatime - overlay overlay rw,lowerdir=/x",
  "40 22 8:17 / /drive rw,relatime master:5 - ext4 /dev/sdb1 rw",
  "41 22 8:2 /mnt/homedrive /plain rw,relatime - ext4 /dev/sda2 rw",
  "42 22 8:33 / /ro ro,relatime - ntfs3 /dev/sdc1 ro,uid=1000",
  "43 22 0:50 / /auto rw - autofs systemd-1 rw",
  "44 22 0:51 /@photos /subvol rw - btrfs /dev/sdd1 rw,subvol=/@photos",
  "45 22 8:49 / /media/My\\040Drive rw - exfat /dev/sde1 rw",
].join("\n");

describe("mount detection", () => {
  const entries = parseMountInfo(SAMPLE);
  it("accepts a whole mounted filesystem", () => {
    expect(assessMount(findMountFor(entries, "/drive"))).toEqual({ ok: true, readOnly: false, fsType: "ext4" });
  });
  it("rejects a bind-mounted plain folder (drive unplugged)", () => {
    expect(assessMount(findMountFor(entries, "/plain"))).toEqual({ ok: false, reason: "not_mounted" });
  });
  it("rejects a missing mount point", () => {
    expect(assessMount(findMountFor(entries, "/nope"))).toEqual({ ok: false, reason: "not_mounted" });
  });
  it("reports read-only mounts", () => {
    expect(assessMount(findMountFor(entries, "/ro"))).toMatchObject({ ok: true, readOnly: true });
  });
  it("treats autofs placeholders as not mounted yet", () => {
    expect(assessMount(findMountFor(entries, "/auto"))).toEqual({ ok: false, reason: "pending_automount" });
  });
  it("accepts btrfs subvolumes", () => {
    expect(assessMount(findMountFor(entries, "/subvol"))).toMatchObject({ ok: true });
  });
  it("decodes escaped spaces", () => {
    expect(findMountFor(entries, "/media/My Drive")?.fsType).toBe("exfat");
  });
  it("uses the last (top-most) mount at a path", () => {
    const stacked = parseMountInfo(
      "1 0 8:2 /mnt/homedrive /drive rw - ext4 /dev/sda2 rw\n2 1 8:17 / /drive rw - ntfs /dev/sdb1 rw",
    );
    expect(assessMount(findMountFor(stacked, "/drive"))).toMatchObject({ ok: true, fsType: "ntfs" });
  });
});
