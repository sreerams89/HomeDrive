export type DriveErrorCode =
  | "not_connected"
  | "read_only"
  | "not_found"
  | "exists"
  | "forbidden"
  | "invalid"
  | "no_space"
  | "not_empty";

export class DriveError extends Error {
  constructor(
    public readonly code: DriveErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DriveError";
  }
}

const DISCONNECT_CODES = new Set([
  "EIO",
  "ENODEV",
  "ENXIO",
  "ENOTCONN",
  "ESTALE",
  "EHOSTDOWN",
  "ENOMEDIUM",
  "EUCLEAN",
  "ETIMEDOUT",
]);

export function errnoCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

export function isDisconnectError(error: unknown): boolean {
  const code = errnoCode(error);
  return code !== undefined && DISCONNECT_CODES.has(code);
}

export function notConnected(): DriveError {
  return new DriveError("not_connected", "Drive not connected");
}

export function toDriveError(error: unknown): unknown {
  if (error instanceof DriveError) return error;
  const code = errnoCode(error);
  if (!code) return error;
  if (DISCONNECT_CODES.has(code)) return notConnected();
  switch (code) {
    case "ENOENT":
      return new DriveError("not_found", "That file or folder no longer exists.");
    case "EEXIST":
      return new DriveError("exists", "An item with that name already exists.");
    case "ENOTEMPTY":
      return new DriveError("not_empty", "That folder is not empty.");
    case "EROFS":
      return new DriveError(
        "read_only",
        "The drive is mounted read-only, so changes are disabled.",
      );
    case "ENOSPC":
    case "EDQUOT":
      return new DriveError("no_space", "The drive is full.");
    case "EACCES":
    case "EPERM":
      return new DriveError(
        "forbidden",
        "The drive refused the change (permission denied). Check the mount options in the setup guide.",
      );
    case "ENAMETOOLONG":
      return new DriveError("invalid", "That name is too long.");
    case "ENOTDIR":
    case "EISDIR":
      return new DriveError("invalid", "That path is not valid for this action.");
    default:
      return error;
  }
}
