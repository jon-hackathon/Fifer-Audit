// src/app/systems/page.tsx
// System list page with create dialog

import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { db } from "@/lib/db/client";
import { Sidebar } from "@/components/layout/Sidebar";
import { UserMenu } from "@/components/layout/UserMenu";
import { SystemsClient } from "./SystemsClient";

export const metadata = { title: "Systems — Fifer Audit" };

export default async function SystemsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const systems = await db.system.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { evidence: true } } },
  });

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b bg-card px-6 py-3 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-base font-semibold">Systems</h1>
            <p className="text-xs text-muted-foreground">
              Manage systems under assessment
            </p>
          </div>
          <UserMenu />
        </header>
        <main className="flex-1 p-6">
          <SystemsClient
            initialSystems={systems.map((s) => ({
              ...s,
              evidenceCount: s._count.evidence,
            }))}
            canCreate={["ADMIN", "REVIEWER"].includes(session.user.role)}
          />
        </main>
      </div>
    </div>
  );
}
