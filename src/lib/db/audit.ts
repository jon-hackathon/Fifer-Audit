// src/lib/db/audit.ts
// Centralized audit entry creation — every status change flows through here

import { AuditAction, Prisma } from "@prisma/client";
import { db } from "./client";

interface CreateAuditEntryParams {
  action: AuditAction;
  userId?: string;
  evidenceId?: string;
  meta?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Creates an immutable audit log entry.
 * Never throws — audit failures must not break the primary operation.
 * Errors are swallowed + logged to stderr for operational visibility.
 */
export async function createAuditEntry(
  params: CreateAuditEntryParams
): Promise<void> {
  try {
    await db.auditEntry.create({
      data: {
        action: params.action,
        userId: params.userId,
        evidenceId: params.evidenceId,
        meta: (params.meta ?? {}) as Prisma.InputJsonValue,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });
  } catch (err) {
    // Audit write failure must never propagate — log and continue
    console.error("[audit] Failed to write audit entry", {
      action: params.action,
      evidenceId: params.evidenceId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
