// src/lib/auth/session.ts
// Server-side session access wrapper — use this instead of importing getServerSession directly

import NextAuth from "next-auth";
import { authConfig } from "./config";
import { UserRole } from "@prisma/client";

export const { auth, handlers, signIn, signOut } = NextAuth(authConfig);

export type AuthSession = {
  user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
  };
  expires: string;
};

/**
 * Returns the current server session or null.
 * Type-asserts the role field from the augmented JWT.
 */
export async function getSession(): Promise<AuthSession | null> {
  const session = await auth();
  return session as AuthSession | null;
}

/**
 * Returns the session or throws 401 — use in protected route handlers.
 */
export async function requireSession(): Promise<AuthSession> {
  const session = await getSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}
