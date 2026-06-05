"use client";

// src/components/providers/SessionProvider.tsx
// Thin wrapper around NextAuth SessionProvider to keep the layout clean

import { SessionProvider as NextAuthSessionProvider } from "next-auth/react";

export function SessionProvider({ children }: { children: React.ReactNode }) {
  return <NextAuthSessionProvider>{children}</NextAuthSessionProvider>;
}
