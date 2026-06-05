// src/app/api/v1/systems/route.ts
// GET /api/v1/systems — list systems
// POST /api/v1/systems — create system (ADMIN, REVIEWER)

import { NextRequest } from "next/server";
import { z } from "zod";
import { withAuth, withRole } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { createAuditEntry } from "@/lib/db/audit";
import { toErrorResponse, ValidationError, ConflictError } from "@/lib/errors";

const createSystemSchema = z.object({
  name: z.string().min(1).max(200).trim(),
  description: z.string().max(1000).optional(),
});

export const GET = withAuth(async (req: NextRequest) => {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const limit = Math.min(100, parseInt(searchParams.get("limit") ?? "20", 10));
    const search = searchParams.get("search")?.trim() ?? "";

    const where = search
      ? { name: { contains: search, mode: "insensitive" as const } }
      : {};

    const [systems, total] = await Promise.all([
      db.system.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: "asc" },
        include: {
          _count: { select: { evidence: true } },
        },
      }),
      db.system.count({ where }),
    ]);

    return Response.json({
      data: systems.map((s) => ({
        ...s,
        evidenceCount: s._count.evidence,
        _count: undefined,
      })),
      total,
      page,
      limit,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const POST = withRole("ADMIN", "REVIEWER")(async (req: NextRequest, { session }) => {
  try {
    const body = await req.json();
    const parsed = createSystemSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Invalid request body", parsed.error.flatten());
    }

    // Check for duplicate system name
    const existing = await db.system.findUnique({
      where: { name: parsed.data.name },
    });
    if (existing) {
      throw new ConflictError(`System with name "${parsed.data.name}" already exists`);
    }

    const system = await db.system.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description,
      },
    });

    await createAuditEntry({
      action: "SYSTEM_CREATED",
      userId: session.user.id,
      meta: { systemId: system.id, systemName: system.name },
    });

    return Response.json(system, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
});
