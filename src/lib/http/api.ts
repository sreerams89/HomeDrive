import { config } from "@/lib/config";
import { recordActivity, describeDevice, type ActivityType } from "@/lib/auth/activity";
import {
  sessionCookie,
  sessionFromCookieHeader,
  createSessionToken,
  isSecureRequest,
} from "@/lib/auth/session";
import type { UserRecord } from "@/lib/auth/types";
import { DriveError, toDriveError } from "@/lib/drive/errors";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const NO_STORE = { "Cache-Control": "no-store" };

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "no-store");
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { ...init, headers });
}

function driveStatusFor(error: DriveError): number {
  switch (error.code) {
    case "not_connected":
      return 503;
    case "read_only":
      return 409;
    case "not_found":
      return 404;
    case "exists":
    case "not_empty":
      return 409;
    case "forbidden":
      return 403;
    case "no_space":
      return 507;
    default:
      return 400;
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    const headers: Record<string, string> = { ...NO_STORE };
    if (typeof error.extra?.retryAfter === "number") {
      headers["Retry-After"] = String(error.extra.retryAfter);
    }
    return json(
      { error: error.code, message: error.message, ...error.extra },
      { status: error.status, headers },
    );
  }
  const mapped = toDriveError(error);
  if (mapped instanceof DriveError) {
    const code = mapped.code === "not_connected" ? "drive_not_connected" : mapped.code;
    return json({ error: code, message: mapped.message }, { status: driveStatusFor(mapped) });
  }
  console.error("[homedrive] unexpected error", error);
  return json({ error: "server_error", message: "Something went wrong on the server." }, { status: 500 });
}

type Handler<C> = (request: Request, context: C) => Promise<Response> | Response;

export function route<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export function clientIp(request: Request): string {
  if (config.trustProxy) {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64);
    const real = request.headers.get("x-real-ip");
    if (real) return real.trim().slice(0, 64);
  }
  return "local";
}

export function assertSameOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const origin = request.headers.get("origin");
  if (!origin) {
    if (request.headers.get("sec-fetch-site") === "cross-site") {
      throw new ApiError(403, "forbidden_origin", "Cross-site requests are not allowed.");
    }
    return;
  }
  const hostHeader =
    (config.trustProxy ? request.headers.get("x-forwarded-host") : null) ??
    request.headers.get("host");
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    // falls through to rejection
  }
  if (!hostHeader || originHost !== hostHeader.split(",")[0].trim()) {
    throw new ApiError(403, "forbidden_origin", "Cross-site requests are not allowed.");
  }
}

export interface AuthContext {
  user: UserRecord;
  needsReissue: boolean;
}

export function authenticate(
  request: Request,
  options: { allowMustChange?: boolean } = {},
): AuthContext {
  assertSameOrigin(request);
  const session = sessionFromCookieHeader(request.headers.get("cookie"));
  if (!session) throw new ApiError(401, "unauthorized", "Please sign in.");
  if (session.user.mustChangePassword && !options.allowMustChange) {
    throw new ApiError(403, "password_change_required", "Please choose a new password first.");
  }
  return { user: session.user, needsReissue: session.needsReissue };
}

export function requireAdmin(user: UserRecord): void {
  if (user.role !== "admin") throw new ApiError(403, "forbidden", "Only the admin can do that.");
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    throw new ApiError(415, "bad_content_type", "Expected a JSON request.");
  }
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
    return body as Record<string, unknown>;
  } catch {
    throw new ApiError(400, "bad_json", "The request could not be read.");
  }
}

export function str(
  body: Record<string, unknown>,
  key: string,
  options: { max?: number; optional?: boolean } = {},
): string {
  const value = body[key];
  if (value === undefined || value === null || value === "") {
    if (options.optional) return "";
    throw new ApiError(400, "invalid", `Missing field: ${key}.`);
  }
  if (typeof value !== "string" || value.length > (options.max ?? 500)) {
    throw new ApiError(400, "invalid", `Invalid field: ${key}.`);
  }
  return value;
}

export function strList(body: Record<string, unknown>, key: string, max = 500): string[] {
  const value = body[key];
  if (!Array.isArray(value) || value.length === 0 || value.length > max) {
    throw new ApiError(400, "invalid", `Invalid field: ${key}.`);
  }
  if (!value.every((v) => typeof v === "string" && v.length < 4096)) {
    throw new ApiError(400, "invalid", `Invalid field: ${key}.`);
  }
  return value as string[];
}

export function logActivity(
  request: Request,
  type: ActivityType,
  username?: string,
  detail?: string,
): void {
  recordActivity({
    type,
    username,
    detail,
    ip: clientIp(request),
    device: describeDevice(request.headers.get("user-agent")),
  });
}

export function withSessionCookie(
  request: Request,
  response: Response,
  user: UserRecord,
): Response {
  response.headers.append(
    "Set-Cookie",
    sessionCookie(createSessionToken(user), isSecureRequest(request)),
  );
  return response;
}
