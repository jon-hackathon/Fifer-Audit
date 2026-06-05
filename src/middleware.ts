// src/middleware.ts
// Next.js edge middleware — redirects unauthenticated requests to /login
// Runs before any route handler, at the edge (no DB access here)

export { auth as middleware } from "@/lib/auth/session";

export const config = {
  matcher: [
    // Protect all routes except static assets, NextAuth endpoints, health check, and login
    "/((?!api/auth|api/health|_next/static|_next/image|favicon.ico|login|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
