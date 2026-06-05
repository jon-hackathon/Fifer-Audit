// src/app/evidence/[id]/page.tsx
// Evidence detail page with tag review panel

import { getSession } from "@/lib/auth/session";
import { redirect, notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { Sidebar } from "@/components/layout/Sidebar";
import { UserMenu } from "@/components/layout/UserMenu";
import { StatusBadge } from "@/components/evidence/StatusBadge";
import { TagReviewPanelClient } from "./TagReviewPanelClient";
import { format } from "date-fns";
import { FileText, Download, Calendar, User, Server } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ev = await db.evidence.findUnique({ where: { id } });
  return { title: `${ev?.filename ?? "Evidence"} — Fifer Audit` };
}

export default async function EvidenceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [session, { id }] = await Promise.all([getSession(), params]);
  if (!session) redirect("/login");

  const evidence = await db.evidence.findUnique({
    where: { id },
    include: {
      system: true,
      uploadedBy: { select: { id: true, name: true, email: true } },
      tags: { orderBy: { confidence: "desc" } },
      auditEntries: {
        take: 15,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true } } },
      },
    },
  });

  if (!evidence) notFound();

  // UPLOADER can only see their own
  if (
    session.user.role === "UPLOADER" &&
    evidence.uploadedById !== session.user.id
  ) {
    notFound();
  }

  const canReview = ["ADMIN", "REVIEWER"].includes(session.user.role);

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b bg-card px-6 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm font-semibold truncate">{evidence.filename}</h1>
              <Link
                href={`/systems/${evidence.system.id}`}
                className="text-xs text-muted-foreground hover:underline"
              >
                {evidence.system.name}
              </Link>
            </div>
            <StatusBadge status={evidence.status} />
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api/v1/evidence/${id}/download`}
              download={evidence.filename}
              className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm hover:bg-muted transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
            <UserMenu />
          </div>
        </header>

        <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 overflow-auto">
          {/* Left: metadata */}
          <div className="lg:col-span-1 space-y-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">File Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-start gap-2">
                  <Server className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-muted-foreground">System</p>
                    <p className="font-medium">{evidence.system.name}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <User className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-muted-foreground">Uploaded by</p>
                    <p className="font-medium">{evidence.uploadedBy.name}</p>
                    <p className="text-xs text-muted-foreground">{evidence.uploadedBy.email}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-muted-foreground">Uploaded</p>
                    <p className="font-medium">
                      {format(new Date(evidence.uploadedAt), "MMM d, yyyy HH:mm")}
                    </p>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">MIME type</p>
                  <p className="font-mono text-xs">{evidence.mimeType}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Size</p>
                  <p className="font-medium">
                    {(evidence.sizeBytes / 1024).toFixed(1)} KB
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Audit trail */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Recent Activity</CardTitle>
              </CardHeader>
              <CardContent>
                {evidence.auditEntries.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No activity yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {evidence.auditEntries.map((entry) => (
                      <li key={entry.id} className="text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium font-mono uppercase text-[10px] bg-muted px-1.5 py-0.5 rounded">
                            {entry.action.replace(/_/g, " ")}
                          </span>
                          <span className="text-muted-foreground">
                            {format(new Date(entry.createdAt), "MMM d HH:mm")}
                          </span>
                        </div>
                        {entry.user && (
                          <p className="text-muted-foreground pl-1">by {entry.user.name}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: AI tags */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">NIST 800-53 Control Family Tags</CardTitle>
                  {(evidence.status === "PENDING" || evidence.status === "PROCESSING") && (
                    <span className="text-xs text-blue-600 flex items-center gap-1">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-600 animate-pulse" />
                      AI tagging in progress…
                    </span>
                  )}
                  {evidence.status === "TAGGED" && (
                    <span className="text-xs text-purple-600">
                      {evidence.tags.length} suggestion{evidence.tags.length !== 1 ? "s" : ""} — review below
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <TagReviewPanelClient
                  evidenceId={id}
                  initialTags={evidence.tags.map((t) => ({
                    id: t.id,
                    family: t.family,
                    controlIds: t.controlIds,
                    confidence: t.confidence,
                    rationale: t.rationale,
                    status: t.status,
                  }))}
                  canReview={canReview}
                />
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
}
