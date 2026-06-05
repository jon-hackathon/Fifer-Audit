// src/lib/auth/rbac.ts
// Route-level RBAC — withRole() HOF wraps API route handlers with role enforcement

import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { getSession, AuthSession } from "./session";
export { ROLE_LEVELS, hasRole, isAtLeast } from "./permissions";

type RouteHandler<T = Record<string, string>> = (
  req: NextRequest,
  ctx: { params: Promise<T>; session: AuthSession }
) => Promise<Response>;

/**
 * Higher-order function that enforces role-based access on API route handlers.
 *
 * Usage:
 *   export const PATCH = withRole('REVIEWER', 'ADMIN')(async (req, { params, session }) => { ... });
 */
export function withRole<T = Record<string, string>>(
  ...roles: UserRole[]
): (handler: RouteHandler<T>) => (req: NextRequest, ctx: { params: Promise<T> }) => Promise<Response> {
  return (handler) => async (req, ctx) => {
    const session = await getSession();
    if (!session) {
      return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }
    if (!roles.includes(session.user.role)) {
      return Response.json(
        { error: "FORBIDDEN", message: `Required role: ${roles.join(" or ")}` },
        { status: 403 }
      );
    }
    return handler(req, { ...ctx, session });
  };
}

/**
 * Enforces any authenticated user (any role).
 */
export function withAuth<T = Record<string, string>>(
  handler: RouteHandler<T>
): (req: NextRequest, ctx: { params: Promise<T> }) => Promise<Response> {
  return withRole<T>("ADMIN", "REVIEWER", "UPLOADER")(handler);
}

// Pure helpers re-exported from permissions.ts
