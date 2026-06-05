// src/app/api/health/route.ts
// Readiness probe — checked by Docker healthcheck + load balancer
// Returns 503 if any critical dependency is degraded

import { db } from "@/lib/db/client";
import { getRedisConnection, getEvidenceTaggingQueue } from "@/lib/queue/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, unknown> = {};
  let healthy = true;

  // ── Database check ──────────────────────────────────────────────────────────
  try {
    await db.$queryRaw`SELECT 1`;
    checks.db = "ok";
  } catch {
    checks.db = "degraded";
    healthy = false;
  }

  // ── Redis check ─────────────────────────────────────────────────────────────
  try {
    const redis = getRedisConnection();
    await redis.ping();
    checks.redis = "ok";
  } catch {
    checks.redis = "degraded";
    healthy = false;
  }

  // ── Queue depth (informational, not a health gate) ──────────────────────────
  try {
    const queue = getEvidenceTaggingQueue();
    const [waiting, active, failed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getFailedCount(),
    ]);
    checks.queue_depth = { waiting, active, failed };
  } catch {
    checks.queue_depth = "unavailable";
  }

  return Response.json(
    {
      status: healthy ? "ok" : "degraded",
      checks,
      version: process.env.APP_VERSION ?? "dev",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 }
  );
}
