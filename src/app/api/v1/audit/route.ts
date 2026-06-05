// src/app/api/v1/audit/route.ts
// GET /api/v1/audit — paginated, filterable audit trail (REVIEWER and ADMIN only)

import { NextRequest } from "next/server";
import { withRole } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { toErrorResponse } from "@/lib/errors";
import { AuditAction, Prisma } from "@prisma/client";

export const GET = withRole("REVIEWER", "ADMIN")(async (req: NextRequest) => {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const limit = Math.min(100, parseInt(searchParams.get("limit") ?? "50", 10));
    const evidenceId = searchParams.get("evidenceId") ?? undefined;
    const userId = searchParams.get("userId") ?? undefined;
    const action = searchParams.get("action") as AuditAction | null;
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const where: Prisma.AuditEntryWhereInput = {
      ...(evidenceId && { evidenceId }),
      ...(userId && { userId }),
      ...(action && { action }),
      ...(from || to
        ? {
            createdAt: {
              ...(from && { gte: new Date(from) }),
              ...(to && { lte: new Date(to) }),
            },
          }
        : {}),
    };

    const [entries, total] = await Promise.all([
      db.auditEntry.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { id: true, name: true, email: true } },
          evidence: { select: { id: true, filename: true } },
        },
      }),
      db.auditEntry.count({ where }),
    ]);

    return Response.json({
      data: entries,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
});
