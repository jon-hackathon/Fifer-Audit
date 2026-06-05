// src/app/dashboard/page.tsx
// Main evidence dashboard with filters

import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { UserMenu } from "@/components/layout/UserMenu";
import { EvidenceTable } from "@/components/evidence/EvidenceTable";
import { db } from "@/lib/db/client";

export const metadata = { title: "Dashboard — Fifer Audit" };

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  // Server-side stats for the header
  const uploaderWhere = session.user.role === "UPLOADER"
    ? { uploadedById: session.user.id }
    : undefined;

  const [totalEvidence, pendingCount, taggedCount] = await Promise.all([
    db.evidence.count({ where: uploaderWhere }),
    db.evidence.count({
      where: {
        status: { in: ["PENDING" as const, "PROCESSING" as const] },
        ...(uploaderWhere ?? {}),
      },
    }),
    db.evidence.count({
      where: {
        status: "TAGGED" as const,
        ...(uploaderWhere ?? {}),
      },
    }),
  ]);

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="border-b bg-card px-6 py-3 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-base font-semibold">Evidence Dashboard</h1>
            <p className="text-xs text-muted-foreground">
              NIST 800-53 Rev5 evidence artifacts
            </p>
          </div>
          <UserMenu />
        </header>

        {/* Stats bar */}
        <div className="border-b bg-muted/20 px-6 py-3 flex gap-6 text-sm">
          <div>
            <span className="font-semibold">{totalEvidence}</span>
            <span className="text-muted-foreground ml-1.5">Total</span>
          </div>
          <div>
            <span className="font-semibold text-yellow-700">{pendingCount}</span>
            <span className="text-muted-foreground ml-1.5">Pending AI</span>
          </div>
          <div>
            <span className="font-semibold text-purple-700">{taggedCount}</span>
            <span className="text-muted-foreground ml-1.5">Awaiting Review</span>
          </div>
        </div>

        {/* Evidence table */}
        <main className="flex-1 p-6 overflow-auto">
          <EvidenceTable />
        </main>
      </div>
    </div>
  );
}
