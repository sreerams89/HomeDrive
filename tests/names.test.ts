import { describe, expect, it } from "vitest";
import { isHiddenName, numberedName, sanitizeName } from "@/lib/drive/names";

describe("sanitizeName", () => {
  it("keeps normal names", () => {
    expect(sanitizeName("IMG_2024 (1).jpg")).toEqual({ ok: true, name: "IMG_2024 (1).jpg", changed: false });
  });
  it("replaces characters that NTFS/exFAT reject", () => {
    const r = sanitizeName('a<b>c:d"e/f\\g|h?i*j.txt');
    expect(r.ok && r.name).toBe("a_b_c_d_e_f_g_h_i_j.txt");
  });
  it("rejects empty, dot-only and dot-prefixed names", () => {
    expect(sanitizeName("   ").ok).toBe(false);
    expect(sanitizeName("..").ok).toBe(false);
    expect(sanitizeName(".hidden").ok).toBe(false);
  });
  it("strips trailing dots and spaces", () => {
    const r = sanitizeName("report. . ");
    expect(r.ok && r.name).toBe("report");
  });
  it("prefixes Windows reserved names", () => {
    const r = sanitizeName("CON.txt");
    expect(r.ok && r.name).toBe("_CON.txt");
  });
  it("limits very long names but keeps the extension", () => {
    const r = sanitizeName("a".repeat(400) + ".mp4");
    expect(r.ok && Buffer.byteLength(r.name) <= 200).toBe(true);
    expect(r.ok && r.name.endsWith(".mp4")).toBe(true);
  });
  it("numbers duplicates before the extension", () => {
    expect(numberedName("photo.jpg", 2)).toBe("photo (2).jpg");
    expect(numberedName("README", 1)).toBe("README (1)");
  });
  it("hides system clutter", () => {
    expect(isHiddenName(".homedrive")).toBe(true);
    expect(isHiddenName("$RECYCLE.BIN")).toBe(true);
    expect(isHiddenName("System Volume Information")).toBe(true);
    expect(isHiddenName("Holiday")).toBe(false);
  });
});
