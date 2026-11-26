#!/usr/bin/env node
// Last-resort account recovery. Run it on the server, inside the container:
//   docker compose exec homedrive node scripts/admin-recover.mjs <username> [--disable-2fa]
// It sets a new temporary password for the account, signs it out everywhere and
// asks for a new password at the next sign-in. Nothing on the drive is touched.
import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const disable2fa = args.includes("--disable-2fa");
const username = (args.find((a) => !a.startsWith("--")) ?? "").trim().toLowerCase();
const dataDir = process.env.HOMEDRIVE_DATA ?? "/data";
const file = path.join(dataDir, "users.json");

if (!username) {
  console.error("Usage: node scripts/admin-recover.mjs <username> [--disable-2fa]");
  process.exit(2);
}
if (!fs.existsSync(file)) {
  console.error(`No accounts found in ${dataDir}. Open HomeDrive in a browser to run first-time setup.`);
  process.exit(1);
}

const store = JSON.parse(fs.readFileSync(file, "utf8"));
const user = store.users.find((u) => u.username === username);
if (!user) {
  console.error(`No user called "${username}". Existing users: ${store.users.map((u) => u.username).join(", ")}`);
  process.exit(1);
}

const LOG_N = 15;
const R = 8;
const P = 1;
const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
let raw = "";
for (const b of randomBytes(14)) raw += alphabet[b % alphabet.length];
const temporary = `${raw.slice(0, 5)}-${raw.slice(5, 10)}-${raw.slice(10)}`;

const salt = randomBytes(16);
const key = scryptSync(temporary.normalize("NFKC"), salt, 64, { N: 2 ** LOG_N, r: R, p: P, maxmem: 256 * 2 ** LOG_N * R });
user.passwordHash = `scrypt$${LOG_N}$${R}$${P}$${salt.toString("base64url")}$${key.toString("base64url")}`;
user.mustChangePassword = true;
user.disabled = false;
user.sessionVersion = (user.sessionVersion ?? 0) + 1;
user.passwordChangedAt = Date.now();
if (disable2fa) delete user.totp;

const tmp = `${file}.recover.tmp`;
fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
fs.renameSync(tmp, file);

console.log(`\nAccount "${username}" is ready.`);
console.log(`Temporary password: ${temporary}`);
console.log("Sign in with it, then HomeDrive will ask you to choose a new password.");
if (user.totp && !disable2fa) console.log("Two-step login is still on. Add --disable-2fa if you also lost your authenticator.");
if (disable2fa) console.log("Two-step login was turned off for this account.");
console.log("");
