export type Space = "shared" | "private";
export type FileKind = "image" | "video" | "audio" | "pdf" | "text" | "other";

export interface Entry {
  name: string;
  type: "dir" | "file";
  size: number;
  mtimeMs: number;
  kind: FileKind;
}

export interface Permissions {
  write: boolean;
  delete: boolean;
}

export interface ListResponse {
  space: Space;
  path: string[];
  entries: Entry[];
  permissions: Permissions;
}

export type DriveStatus =
  | { connected: false; reason: string; message: string }
  | {
      connected: true;
      readOnly: boolean;
      readOnlyReason?: "forced" | "mounted_read_only";
      totalBytes: number;
      freeBytes: number;
      usedBytes: number;
      fsType?: string;
    };

export interface DriveStatusResponse {
  status: DriveStatus;
  access: { shared: boolean; canDeleteShared: boolean };
}

export interface PublicUser {
  id: string;
  username: string;
  role: "admin" | "member";
  canDelete: boolean;
  sharedAccess: boolean;
  disabled: boolean;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  recoveryCodesLeft: number;
  createdAt: number;
}

export interface ActivityEvent {
  ts: number;
  type: string;
  username?: string;
  ip?: string;
  device?: string;
  detail?: string;
}
