// src/app/api/v1/evidence/[id]/download/route.ts
// GET — stream evidence file as a download

import { NextRequest } from "next/server";
import { withAuth } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { readFile } from "@/lib/storage/local";
import { toErrorResponse, NotFoundError } from "@/lib/errors";

export const GET = withAuth(async (_req: NextRequest, { params, session }) => {
  try {
    const { id } = await params;
    const evidence = await db.evidence.findUnique({ where: { id } });
    if (!evidence) throw new NotFoundError("Evidence", id);

    // UPLOADER can only download their own evidence
    if (
      session.user.role === "UPLOADER" &&
      evidence.uploadedById !== session.user.id
    ) {
      throw new NotFoundError("Evidence", id);
    }

    const buffer = await readFile(evidence.storagePath);
    if (!buffer) throw new NotFoundError("Evidence file", evidence.storagePath);

    return new Response(buffer as unknown as BodyInit, {
      headers: {
        "Content-Type": evidence.mimeType,
        "Content-Disposition": `attachment; filename="${evidence.filename}"`,
        "Content-Length": String(buffer.length),
        // Prevent caching of sensitive evidence files
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
});
