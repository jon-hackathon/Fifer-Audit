// src/app/api/v1/systems/[id]/route.ts
// GET, PATCH, DELETE for a single system

import { NextRequest } from "next/server";
import { z } from "zod";
import { withAuth, withRole } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { createAuditEntry } from "@/lib/db/audit";
import { toErrorResponse, NotFoundError, ValidationError, ConflictError } from "@/lib/errors";

const updateSystemSchema = z.object({
  name: z.string().min(1).max(200).trim().optional(),
  description: z.string().max(1000).nullable().optional(),
});

export const GET = withAuth(async (_req: NextRequest, { params }) => {
  try {
    const { id } = await params;
    const system = await db.system.findUnique({
      where: { id },
      include: {
        _count: { select: { evidence: true } },
      },
    });
    if (!system) throw new NotFoundError("System", id);

    return Response.json({
      ...system,
      evidenceCount: system._count.evidence,
      _count: undefined,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const PATCH = withRole("ADMIN")(async (req: NextRequest, { params, session }) => {
  try {
    const { id } = await params;
    const existing = await db.system.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("System", id);

    const body = await req.json();
    const parsed = updateSystemSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Invalid request body", parsed.error.flatten());
    }

    if (parsed.data.name && parsed.data.name !== existing.name) {
      const conflict = await db.system.findUnique({ where: { name: parsed.data.name } });
      if (conflict) throw new ConflictError(`System with name "${parsed.data.name}" already exists`);
    }

    const updated = await db.system.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.description !== undefined && { description: parsed.data.description }),
      },
    });

    await createAuditEntry({
      action: "SYSTEM_UPDATED",
      userId: session.user.id,
      meta: { systemId: id, changes: parsed.data },
    });

    return Response.json(updated);
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const DELETE = withRole("ADMIN")(async (_req: NextRequest, { params, session }) => {
  try {
    const { id } = await params;
    const existing = await db.system.findUnique({
      where: { id },
      include: { _count: { select: { evidence: true } } },
    });
    if (!existing) throw new NotFoundError("System", id);
    if (existing._count.evidence > 0) {
      throw new ValidationError(
        `Cannot delete system with ${existing._count.evidence} evidence items. Archive or reassign evidence first.`
      );
    }

    await db.system.delete({ where: { id } });
    await createAuditEntry({
      action: "SYSTEM_DELETED",
      userId: session.user.id,
      meta: { systemId: id, systemName: existing.name },
    });

    return new Response(null, { status: 204 });
  } catch (err) {
    return toErrorResponse(err);
  }
});
