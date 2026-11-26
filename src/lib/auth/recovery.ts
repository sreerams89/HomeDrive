import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { deriveKey } from "./keys";
import type { RecoveryCodeRecord } from "./types";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const RECOVERY_CODE_COUNT = 10;

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function hashCode(code: string): string {
  return createHmac("sha256", deriveKey("recovery-code")).update(normalizeCode(code)).digest("hex");
}

function newCode(): string {
  const bytes = randomBytes(10);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

export function generateRecoveryCodes(): { codes: string[]; records: RecoveryCodeRecord[] } {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newCode);
  return { codes, records: codes.map((c) => ({ hash: hashCode(c) })) };
}

/** Returns the index of the matching unused code, or -1. */
export function findRecoveryCode(records: RecoveryCodeRecord[], input: string): number {
  if (normalizeCode(input).length !== 10) return -1;
  const wanted = Buffer.from(hashCode(input), "hex");
  let found = -1;
  records.forEach((record, index) => {
    if (record.usedAt) return;
    const have = Buffer.from(record.hash, "hex");
    if (have.length === wanted.length && timingSafeEqual(have, wanted)) found = index;
  });
  return found;
}
