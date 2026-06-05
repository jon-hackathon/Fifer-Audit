// tests/unit/lib/rbac.test.ts
// Unit tests for RBAC helper functions

import { hasRole, isAtLeast, ROLE_LEVELS } from "@/lib/auth/permissions";
import { UserRole } from "@prisma/client";

describe("ROLE_LEVELS", () => {
  it("has correct ordering: UPLOADER < REVIEWER < ADMIN", () => {
    expect(ROLE_LEVELS.UPLOADER).toBeLessThan(ROLE_LEVELS.REVIEWER);
    expect(ROLE_LEVELS.REVIEWER).toBeLessThan(ROLE_LEVELS.ADMIN);
  });
});

describe("hasRole", () => {
  it("returns true when user has the required role", () => {
    expect(hasRole("ADMIN" as UserRole, "ADMIN")).toBe(true);
    expect(hasRole("REVIEWER" as UserRole, "REVIEWER", "ADMIN")).toBe(true);
  });

  it("returns false when user does not have the required role", () => {
    expect(hasRole("UPLOADER" as UserRole, "REVIEWER")).toBe(false);
    expect(hasRole("UPLOADER" as UserRole, "ADMIN")).toBe(false);
  });

  it("returns true when one of multiple allowed roles matches", () => {
    expect(hasRole("REVIEWER" as UserRole, "ADMIN", "REVIEWER")).toBe(true);
  });
});

describe("isAtLeast", () => {
  it("returns true when user role meets the minimum", () => {
    expect(isAtLeast("ADMIN" as UserRole, "REVIEWER")).toBe(true);
    expect(isAtLeast("REVIEWER" as UserRole, "REVIEWER")).toBe(true);
    expect(isAtLeast("ADMIN" as UserRole, "UPLOADER")).toBe(true);
  });

  it("returns false when user role is below the minimum", () => {
    expect(isAtLeast("UPLOADER" as UserRole, "REVIEWER")).toBe(false);
    expect(isAtLeast("REVIEWER" as UserRole, "ADMIN")).toBe(false);
    expect(isAtLeast("UPLOADER" as UserRole, "ADMIN")).toBe(false);
  });
});
