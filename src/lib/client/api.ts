export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly data?: Record<string, unknown>,
  ) {
    super(message);
  }
  get driveDisconnected(): boolean {
    return this.code === "drive_not_connected";
  }
}

async function parse(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function toApiError(status: number, data: Record<string, unknown>): ApiClientError {
  return new ApiClientError(
    status,
    typeof data.error === "string" ? data.error : "error",
    typeof data.message === "string" ? data.message : "Something went wrong. Please try again.",
    data,
  );
}

export async function api<T = Record<string, unknown>>(
  url: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiClientError(0, "network", "Can't reach HomeDrive. Check that Tailscale is on and you're online.");
  }
  const data = await parse(res);
  if (!res.ok) {
    const err = toApiError(res.status, data);
    if (res.status === 401 && err.code === "unauthorized" && typeof window !== "undefined") {
      window.location.href = "/login";
    }
    if (res.status === 403 && err.code === "password_change_required" && typeof window !== "undefined") {
      window.location.href = "/change-password";
    }
    throw err;
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
