export type Role = "admin" | "member";

export interface RecoveryCodeRecord {
  hash: string;
  usedAt?: number;
}

export interface TotpRecord {
  secretEnc: string;
  enabledAt: number;
  lastCounter?: number;
}

export interface UserRecord {
  id: string;
  username: string;
  role: Role;
  passwordHash: string;
  mustChangePassword: boolean;
  canDelete: boolean;
  sharedAccess: boolean;
  disabled: boolean;
  sessionVersion: number;
  recoveryCodes: RecoveryCodeRecord[];
  totp?: TotpRecord;
  createdAt: number;
  passwordChangedAt: number;
}

export interface PublicUser {
  id: string;
  username: string;
  role: Role;
  canDelete: boolean;
  sharedAccess: boolean;
  disabled: boolean;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  recoveryCodesLeft: number;
  createdAt: number;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    canDelete: user.role === "admin" ? true : user.canDelete,
    sharedAccess: user.role === "admin" ? true : user.sharedAccess,
    disabled: user.disabled,
    mustChangePassword: user.mustChangePassword,
    totpEnabled: Boolean(user.totp),
    recoveryCodesLeft: user.recoveryCodes.filter((c) => !c.usedAt).length,
    createdAt: user.createdAt,
  };
}
