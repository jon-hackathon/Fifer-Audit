// src/app/systems/[id]/page.tsx
// System detail page: evidence list + upload zone

import { getSession } from "@/lib/auth/session";
import { redirect, notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { Sidebar } from "@/components/layout/Sidebar";
import { UserMenu } from "@/components/layout/UserMenu";
import { EvidenceTable } from "@/components/evidence/EvidenceTable";
import { SystemDetailClient } from "./SystemDetailClient";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const system = await db.system.findUnique({ where: { id } });
  return { title: `${system?.name ?? "System"} — Fifer Audit` };
}

export default async function SystemDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [session, { id }] = await Promise.all([getSession(), params]);
  if (!session) redirect("/login");

  const system = await db.system.findUnique({
    where: { id },
    include: { _count: { select: { evidence: true } } },
  });
  if (!system) notFound();

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b bg-card px-6 py-3 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-base font-semibold">{system.name}</h1>
            {system.description && (
              <p className="text-xs text-muted-foreground">{system.description}</p>
            )}
          </div>
          <UserMenu />
        </header>

        <main className="flex-1 p-6 space-y-6 overflow-auto">
          {/* Upload zone */}
          <SystemDetailClient systemId={id} systemName={system.name} />

          {/* Evidence table filtered to this system */}
          <div>
            <h2 className="text-sm font-semibold mb-3">
              Evidence ({system._count.evidence})
            </h2>
            <EvidenceTable systemId={id} />
          </div>
        </main>
      </div>
    </div>
  );
}
