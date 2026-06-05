// src/app/api/v1/admin/users/[id]/route.ts
// PATCH, DELETE for a single user — ADMIN only

import { NextRequest } from "next/server";
import { z } from "zod";
import { withRole } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { createAuditEntry } from "@/lib/db/audit";
import { toErrorResponse, NotFoundError, ValidationError, ForbiddenError } from "@/lib/errors";

const updateUserSchema = z.object({
  role: z.enum(["ADMIN", "REVIEWER", "UPLOADER"]).optional(),
  active: z.boolean().optional(),
  name: z.string().min(1).max(200).trim().optional(),
});

const selectPublicFields = {
  id: true,
  email: true,
  name: true,
  role: true,
  active: true,
  createdAt: true,
  updatedAt: true,
};

export const PATCH = withRole("ADMIN")(async (req: NextRequest, { params, session }) => {
  try {
    const { id } = await params;

    // Admin cannot demote or deactivate themselves
    if (id === session.user.id) {
      throw new ForbiddenError("Cannot modify your own account via admin API");
    }

    const existing = await db.user.findUnique({ where: { id }, select: selectPublicFields });
    if (!existing) throw new NotFoundError("User", id);

    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Invalid request body", parsed.error.flatten());
    }

    const updated = await db.user.update({
      where: { id },
      data: parsed.data,
      select: selectPublicFields,
    });

    const action =
      parsed.data.active === false ? "USER_DEACTIVATED" : "USER_ROLE_CHANGED";

    await createAuditEntry({
      action,
      userId: session.user.id,
      meta: {
        targetUserId: id,
        changes: parsed.data,
        previousRole: existing.role,
      },
    });

    return Response.json(updated);
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const DELETE = withRole("ADMIN")(async (_req: NextRequest, { params, session }) => {
  try {
    const { id } = await params;
    if (id === session.user.id) {
      throw new ForbiddenError("Cannot delete your own account");
    }

    const existing = await db.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("User", id);

    // Soft delete — deactivate instead of hard delete to preserve audit trail integrity
    await db.user.update({ where: { id }, data: { active: false } });
    await createAuditEntry({
      action: "USER_DEACTIVATED",
      userId: session.user.id,
      meta: { targetUserId: id, email: existing.email },
    });

    return new Response(null, { status: 204 });
  } catch (err) {
    return toErrorResponse(err);
  }
});
