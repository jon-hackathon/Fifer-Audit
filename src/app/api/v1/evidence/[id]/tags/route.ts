// src/app/api/v1/evidence/[id]/tags/route.ts
// POST — accept or reject an AI-suggested tag
// REVIEWER and ADMIN can review tags; UPLOADER cannot

import { NextRequest } from "next/server";
import { z } from "zod";
import { withRole } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { createAuditEntry } from "@/lib/db/audit";
import { toErrorResponse, NotFoundError, ValidationError } from "@/lib/errors";

const reviewTagSchema = z.object({
  tagId: z.string().cuid(),
  action: z.enum(["ACCEPT", "REJECT"]),
});

export const POST = withRole("REVIEWER", "ADMIN")(
  async (req: NextRequest, { params, session }) => {
    try {
      const { id: evidenceId } = await params;

      const evidence = await db.evidence.findUnique({ where: { id: evidenceId } });
      if (!evidence) throw new NotFoundError("Evidence", evidenceId);

      const body = await req.json();
      const parsed = reviewTagSchema.safeParse(body);
      if (!parsed.success) {
        throw new ValidationError("Invalid request body", parsed.error.flatten());
      }

      const { tagId, action } = parsed.data;

      const tag = await db.evidenceTag.findUnique({
        where: { id: tagId },
      });
      if (!tag || tag.evidenceId !== evidenceId) {
        throw new NotFoundError("Tag", tagId);
      }

      const newStatus = action === "ACCEPT" ? "ACCEPTED" : "REJECTED";
      const oldStatus = tag.status;

      const updated = await db.evidenceTag.update({
        where: { id: tagId },
        data: {
          status: newStatus,
          reviewedAt: new Date(),
        },
      });

      await createAuditEntry({
        action: action === "ACCEPT" ? "TAG_ACCEPTED" : "TAG_REJECTED",
        userId: session.user.id,
        evidenceId,
        meta: {
          tagId,
          family: tag.family,
          controlIds: tag.controlIds,
          oldStatus,
          newStatus,
        },
        ipAddress:
          req.headers.get("x-forwarded-for") ??
          req.headers.get("x-real-ip") ??
          undefined,
        userAgent: req.headers.get("user-agent") ?? undefined,
      });

      return Response.json({ tagId: updated.id, status: updated.status });
    } catch (err) {
      return toErrorResponse(err);
    }
  }
);
