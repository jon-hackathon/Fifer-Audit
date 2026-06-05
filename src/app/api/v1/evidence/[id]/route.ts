// src/app/api/v1/evidence/[id]/route.ts
// GET, PATCH, DELETE for a single evidence item

import { NextRequest } from "next/server";
import { z } from "zod";
import { withAuth, withRole } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { createAuditEntry } from "@/lib/db/audit";
import { deleteFile } from "@/lib/storage/local";
import { toErrorResponse, NotFoundError, ValidationError } from "@/lib/errors";
import { EvidenceStatus } from "@prisma/client";

const updateEvidenceSchema = z.object({
  status: z.enum(["PENDING", "PROCESSING", "TAGGED", "ACCEPTED", "REJECTED"]),
});

export const GET = withAuth(async (_req: NextRequest, { params, session }) => {
  try {
    const { id } = await params;
    const evidence = await db.evidence.findUnique({
      where: { id },
      include: {
        system: true,
        uploadedBy: { select: { id: true, name: true, email: true } },
        tags: { orderBy: { confidence: "desc" } },
        auditEntries: {
          take: 20,
          orderBy: { createdAt: "desc" },
          include: {
            user: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!evidence) throw new NotFoundError("Evidence", id);

    // UPLOADER can only see their own evidence
    if (
      session.user.role === "UPLOADER" &&
      evidence.uploadedById !== session.user.id
    ) {
      throw new NotFoundError("Evidence", id); // 404 not 403 — don't leak existence
    }

    return Response.json(evidence);
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const PATCH = withRole("REVIEWER", "ADMIN")(
  async (req: NextRequest, { params, session }) => {
    try {
      const { id } = await params;
      const evidence = await db.evidence.findUnique({ where: { id } });
      if (!evidence) throw new NotFoundError("Evidence", id);

      const body = await req.json();
      const parsed = updateEvidenceSchema.safeParse(body);
      if (!parsed.success) {
        throw new ValidationError("Invalid request body", parsed.error.flatten());
      }

      const oldStatus = evidence.status;
      const newStatus = parsed.data.status as EvidenceStatus;

      const updated = await db.evidence.update({
        where: { id },
        data: { status: newStatus },
      });

      await createAuditEntry({
        action: "EVIDENCE_STATUS_CHANGED",
        userId: session.user.id,
        evidenceId: id,
        meta: { oldStatus, newStatus },
        ipAddress:
          req.headers.get("x-forwarded-for") ??
          req.headers.get("x-real-ip") ??
          undefined,
        userAgent: req.headers.get("user-agent") ?? undefined,
      });

      return Response.json(updated);
    } catch (err) {
      return toErrorResponse(err);
    }
  }
);

export const DELETE = withRole("ADMIN")(
  async (_req: NextRequest, { params, session }) => {
    try {
      const { id } = await params;
      const evidence = await db.evidence.findUnique({ where: { id } });
      if (!evidence) throw new NotFoundError("Evidence", id);

      // Delete the physical file
      await deleteFile(evidence.storagePath);

      await db.evidence.delete({ where: { id } });

      await createAuditEntry({
        action: "EVIDENCE_DELETED",
        userId: session.user.id,
        meta: {
          evidenceId: id,
          filename: evidence.filename,
          systemId: evidence.systemId,
        },
      });

      return new Response(null, { status: 204 });
    } catch (err) {
      return toErrorResponse(err);
    }
  }
);
