// src/app/api/v1/admin/users/route.ts
// User management endpoints — ADMIN only

import { NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { withRole } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { createAuditEntry } from "@/lib/db/audit";
import { toErrorResponse, ValidationError, ConflictError } from "@/lib/errors";
import { UserRole } from "@prisma/client";

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(200).trim(),
  password: z.string().min(8).max(128),
  role: z.enum(["ADMIN", "REVIEWER", "UPLOADER"]),
});

// Strip sensitive fields from user objects before returning
const selectPublicFields = {
  id: true,
  email: true,
  name: true,
  role: true,
  active: true,
  createdAt: true,
  updatedAt: true,
};

export const GET = withRole("ADMIN")(async (req: NextRequest) => {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const limit = Math.min(100, parseInt(searchParams.get("limit") ?? "20", 10));

    const [users, total] = await Promise.all([
      db.user.findMany({
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: selectPublicFields,
      }),
      db.user.count(),
    ]);

    return Response.json({ data: users, total, page, limit });
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const POST = withRole("ADMIN")(async (req: NextRequest, { session }) => {
  try {
    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Invalid request body", parsed.error.flatten());
    }

    const existing = await db.user.findUnique({ where: { email: parsed.data.email } });
    if (existing) {
      throw new ConflictError(`User with email "${parsed.data.email}" already exists`);
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);

    const user = await db.user.create({
      data: {
        email: parsed.data.email,
        name: parsed.data.name,
        passwordHash,
        role: parsed.data.role as UserRole,
      },
      select: selectPublicFields,
    });

    await createAuditEntry({
      action: "USER_CREATED",
      userId: session.user.id,
      meta: { createdUserId: user.id, email: user.email, role: user.role },
    });

    return Response.json(user, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
});
