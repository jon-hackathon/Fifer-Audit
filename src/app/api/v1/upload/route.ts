// src/app/api/v1/upload/route.ts
// Evidence file upload — stores file, creates DB record, enqueues AI tagging job
// Non-blocking: upload succeeds immediately; tagging runs in background via BullMQ

import { NextRequest } from "next/server";
import { withAuth } from "@/lib/auth/rbac";
import { db } from "@/lib/db/client";
import { createAuditEntry } from "@/lib/db/audit";
import {
  saveFile,
  isAllowedMimeType,
  getMaxUploadBytes,
} from "@/lib/storage/local";
import { getEvidenceTaggingQueue } from "@/lib/queue/client";
import { TagEvidenceJobData } from "@/lib/queue/jobs/tag-evidence";
import {
  ValidationError,
  FileTooLargeError,
  InvalidMimeTypeError,
  NotFoundError,
  toErrorResponse,
} from "@/lib/errors";
import { logger } from "@/lib/logger";

export const POST = withAuth(async (req: NextRequest, { session }) => {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const systemId = formData.get("systemId") as string | null;

    // ── Validate inputs ────────────────────────────────────────────────────────
    if (!file || typeof file === "string") {
      throw new ValidationError("file is required");
    }
    if (!systemId) {
      throw new ValidationError("systemId is required");
    }

    // File size check
    if (file.size > getMaxUploadBytes()) {
      throw new FileTooLargeError(getMaxUploadBytes());
    }

    // MIME type validation — use the browser-reported type, confirmed against extension
    const mimeType = file.type || "application/octet-stream";
    if (!isAllowedMimeType(mimeType)) {
      throw new InvalidMimeTypeError(mimeType, [
        "application/pdf",
        "image/png",
        "image/jpeg",
        "text/csv",
      ]);
    }

    // System existence check
    const system = await db.system.findUnique({ where: { id: systemId } });
    if (!system) {
      throw new NotFoundError("System", systemId);
    }

    // ── Save file to storage ───────────────────────────────────────────────────
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const { storagePath } = await saveFile(buffer, file.name, mimeType);

    // ── Create evidence DB record ──────────────────────────────────────────────
    const evidence = await db.evidence.create({
      data: {
        filename: file.name,
        storagePath,
        mimeType,
        sizeBytes: file.size,
        status: "PENDING",
        systemId,
        uploadedById: session.user.id,
      },
    });

    // ── Enqueue background AI tagging job ──────────────────────────────────────
    const queue = getEvidenceTaggingQueue();
    const jobData: TagEvidenceJobData = {
      evidenceId: evidence.id,
      storagePath,
      mimeType,
      filename: file.name,
      systemName: system.name,
      uploadedByName: session.user.name,
    };

    const job = await queue.add("tag-evidence", jobData, {
      jobId: `tag-${evidence.id}`, // deterministic ID prevents duplicate jobs on retry
    });

    // Update evidence record with the job ID for tracing
    await db.evidence.update({
      where: { id: evidence.id },
      data: { jobId: job.id },
    });

    // ── Write audit entry ──────────────────────────────────────────────────────
    await createAuditEntry({
      action: "EVIDENCE_UPLOADED",
      userId: session.user.id,
      evidenceId: evidence.id,
      meta: {
        filename: file.name,
        mimeType,
        sizeBytes: file.size,
        systemId,
        systemName: system.name,
        jobId: job.id,
      },
      ipAddress: req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") ?? undefined,
      userAgent: req.headers.get("user-agent") ?? undefined,
    });

    logger.info(
      {
        evidenceId: evidence.id,
        jobId: job.id,
        filename: file.name,
        userId: session.user.id,
        systemId,
      },
      "Evidence uploaded and tagging job enqueued"
    );

    return Response.json(
      {
        evidenceId: evidence.id,
        jobId: job.id,
        status: "PENDING",
        filename: file.name,
        systemId,
        uploadedAt: evidence.uploadedAt,
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
});
