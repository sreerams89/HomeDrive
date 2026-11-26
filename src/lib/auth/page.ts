import { headers } from "next/headers";
import { sessionFromCookieHeader } from "./session";
import type { UserRecord } from "./types";

export async function getCurrentUser(): Promise<UserRecord | null> {
  const h = await headers();
  return sessionFromCookieHeader(h.get("cookie"))?.user ?? null;
}
