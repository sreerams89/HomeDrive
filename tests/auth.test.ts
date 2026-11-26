import { describe, expect, it } from "vitest";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { RateLimiter } from "@/lib/auth/ratelimit";
import { findRecoveryCode, generateRecoveryCodes } from "@/lib/auth/recovery";
import { base32Decode, base32Encode, decryptSecret, encryptSecret, totpAt, verifyTotp } from "@/lib/auth/totp";
import { makeEnv } from "./helpers";

describe("passwords", () => {
  it("hashes and verifies", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
  it("enforces a minimum policy", () => {
    expect(passwordProblem("short")).toMatch(/10/);
    expect(passwordProblem("aaaaaaaaaaaa")).toBeTruthy();
    expect(passwordProblem("tester-is-here-1", "tester")).toBeTruthy();
    expect(passwordProblem("a-decent-passphrase-47")).toBeNull();
  });
});

describe("totp", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC 6238 SHA1 test vectors", () => {
    expect(totpAt(secret, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe("081804");
    expect(totpAt(secret, Math.floor(20000000000 / 30))).toBe("353130");
  });
  it("round-trips base32", () => {
    const buf = Buffer.from([1, 2, 3, 250, 251]);
    expect(base32Decode(base32Encode(buf))).toEqual(buf);
  });
  it("accepts one step of drift and blocks replay", () => {
    const now = 1_700_000_000_000;
    const counter = Math.floor(now / 30000);
    const code = totpAt(secret, counter - 1);
    expect(verifyTotp(secret, code, -1, now)).toBe(counter - 1);
    expect(verifyTotp(secret, code, counter - 1, now)).toBeNull();
    expect(verifyTotp(secret, "000000", -1, now)).toBeNull();
  });
  it("encrypts secrets at rest", () => {
    const env = makeEnv();
    try {
      const blob = encryptSecret("ABCDEF234567");
      expect(blob).not.toContain("ABCDEF");
      expect(decryptSecret(blob)).toBe("ABCDEF234567");
    } finally {
      env.cleanup();
    }
  });
});

describe("recovery codes", () => {
  it("finds unused codes only", () => {
    const env = makeEnv();
    try {
      const { codes, records } = generateRecoveryCodes();
      expect(codes).toHaveLength(10);
      expect(findRecoveryCode(records, codes[3])).toBe(3);
      expect(findRecoveryCode(records, codes[3].toLowerCase().replace("-", " "))).toBe(3);
      records[3].usedAt = Date.now();
      expect(findRecoveryCode(records, codes[3])).toBe(-1);
      expect(findRecoveryCode(records, "AAAAA-AAAAA")).toBe(-1);
    } finally {
      env.cleanup();
    }
  });
});

describe("rate limiter", () => {
  it("locks after repeated failures and recovers", () => {
    const limiter = new RateLimiter(3, 60_000, 120_000);
    const t = 1_000_000;
    limiter.fail("a", t);
    limiter.fail("a", t + 1);
    expect(limiter.retryAfter("a", t + 2)).toBe(0);
    limiter.fail("a", t + 3);
    expect(limiter.retryAfter("a", t + 4)).toBeGreaterThan(100);
    expect(limiter.retryAfter("a", t + 130_000)).toBe(0);
    limiter.reset("a");
    expect(limiter.retryAfter("a", t + 5)).toBe(0);
  });
});
