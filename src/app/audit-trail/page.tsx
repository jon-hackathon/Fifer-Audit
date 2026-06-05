// src/app/audit-trail/page.tsx
// Immutable audit trail view — REVIEWER and ADMIN only

import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { UserMenu } from "@/components/layout/UserMenu";
import { AuditTrailClient } from "./AuditTrailClient";

export const metadata = { title: "Audit Trail — Fifer Audit" };

export default async function AuditTrailPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!["ADMIN", "REVIEWER"].includes(session.user.role)) redirect("/dashboard");

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b bg-card px-6 py-3 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-base font-semibold">Audit Trail</h1>
            <p className="text-xs text-muted-foreground">
              Immutable log of all evidence actions
            </p>
          </div>
          <UserMenu />
        </header>
        <main className="flex-1 p-6 overflow-auto">
          <AuditTrailClient />
        </main>
      </div>
    </div>
  );
}
