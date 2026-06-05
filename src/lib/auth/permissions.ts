// src/lib/auth/permissions.ts
// Pure role-checking helpers — no server imports, safe to use anywhere including tests

import { UserRole } from "@prisma/client";

export const ROLE_LEVELS: Record<UserRole, number> = {
  UPLOADER: 1,
  REVIEWER: 2,
  ADMIN: 3,
};

export function hasRole(userRole: UserRole, ...requiredRoles: UserRole[]): boolean {
  return requiredRoles.includes(userRole);
}

export function isAtLeast(userRole: UserRole, minimumRole: UserRole): boolean {
  return ROLE_LEVELS[userRole] >= ROLE_LEVELS[minimumRole];
}
