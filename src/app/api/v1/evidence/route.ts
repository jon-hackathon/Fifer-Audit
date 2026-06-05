// src/app/api/v1/evidence/route.ts
// GET /api/v1/evidence — filterable, paginated evidence list
// UPLOADER role sees only their own evidence; REVIEWER and ADMIN see all

import { NextRequest } from "next/server";
import { withAuth } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { toErrorResponse } from "@/lib/errors";
import { EvidenceStatus, NistFamily, Prisma } from "@prisma/client";

export const GET = withAuth(async (req: NextRequest, { session }) => {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const limit = Math.min(100, parseInt(searchParams.get("limit") ?? "20", 10));
    const systemId = searchParams.get("systemId") ?? undefined;
    const status = searchParams.get("status") as EvidenceStatus | null;
    const families = searchParams.get("family")?.split(",") as NistFamily[] | undefined;
    const search = searchParams.get("search")?.trim() ?? "";
    const sortField = searchParams.get("sortField") ?? "uploadedAt";
    const sortDir = (searchParams.get("sortDir") ?? "desc") as "asc" | "desc";

    const where: Prisma.EvidenceWhereInput = {
      // UPLOADER role can only see their own uploads
      ...(session.user.role === "UPLOADER" && { uploadedById: session.user.id }),
      ...(systemId && { systemId }),
      ...(status && { status }),
      ...(search && { filename: { contains: search, mode: "insensitive" } }),
      ...(families?.length && {
        tags: { some: { family: { in: families } } },
      }),
    };

    const orderBy: Prisma.EvidenceOrderByWithRelationInput =
      sortField === "filename"
        ? { filename: sortDir }
        : { uploadedAt: sortDir };

    const [evidence, total] = await Promise.all([
      db.evidence.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
        include: {
          system: { select: { id: true, name: true } },
          uploadedBy: { select: { id: true, name: true, email: true } },
          tags: {
            select: {
              id: true,
              family: true,
              controlIds: true,
              confidence: true,
              rationale: true,
              status: true,
              reviewedAt: true,
            },
            orderBy: { confidence: "desc" },
          },
        },
      }),
      db.evidence.count({ where }),
    ]);

    return Response.json({
      data: evidence,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
});
