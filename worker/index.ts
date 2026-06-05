// worker/index.ts
// Standalone BullMQ worker process — runs independently of the Next.js app
// Start with: node dist/worker/index.js (or ts-node worker/index.ts in dev)

import "dotenv/config";
import { Worker, Job } from "bullmq";
import { QUEUE_NAMES, getEvidenceTaggingQueue } from "@/lib/queue/client";
import { handleTagEvidenceJob, TagEvidenceJobData, TagEvidenceJobResult } from "@/lib/queue/jobs/tag-evidence";
import { db } from "@/lib/db/client";
import { logger } from "@/lib/logger";

const CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY ?? "5", 10);
const workerLog = logger.child({ service: "fifer-audit-worker" });

workerLog.info({ concurrency: CONCURRENCY }, "Worker starting");

// ── Main tagging worker ───────────────────────────────────────────────────────

const worker = new Worker<TagEvidenceJobData, TagEvidenceJobResult>(
  QUEUE_NAMES.EVIDENCE_TAGGING,
  async (job: Job<TagEvidenceJobData, TagEvidenceJobResult>) => {
    return handleTagEvidenceJob(job);
  },
  {
    connection: { url: process.env.REDIS_URL ?? "redis://localhost:6379" } as { url: string },
    concurrency: CONCURRENCY,
    limiter: {
      max: 10,        // max 10 jobs per...
      duration: 1000, // ...second — respects Anthropic rate limits
    },
  }
);

worker.on("completed", (job, result) => {
  workerLog.info(
    {
      jobId: job.id,
      evidenceId: job.data.evidenceId,
      tagsAssigned: result.tags.length,
      cacheHit: result.cacheReadInputTokens > 0,
    },
    "Job completed"
  );
});

worker.on("failed", async (job, err) => {
  if (!job) return;

  workerLog.error(
    {
      jobId: job.id,
      evidenceId: job.data.evidenceId,
      attempt: job.attemptsMade,
      maxAttempts: job.opts.attempts,
      err: err.message,
    },
    "Job failed"
  );

  // On final failure (exhausted retries), reset evidence status to PENDING
  // so it doesn't appear stuck in PROCESSING forever
  if (job.attemptsMade >= (job.opts.attempts ?? 3)) {
    try {
      await db.evidence.update({
        where: { id: job.data.evidenceId },
        data: { status: "PENDING" },
      });

      // Move to DLQ for manual inspection
      const dlqQueue = getEvidenceTaggingQueue();
      await dlqQueue.add(
        "dlq-item",
        {
          ...job.data,
          failureReason: err.message,
          failedAt: new Date().toISOString(),
          originalJobId: job.id,
        },
        {
          jobId: `dlq-${job.id}`,
          queue: QUEUE_NAMES.EVIDENCE_TAGGING_DLQ,
        } as Parameters<typeof dlqQueue.add>[2]
      );

      workerLog.warn(
        { jobId: job.id, evidenceId: job.data.evidenceId },
        "Evidence reset to PENDING after exhausted retries"
      );
    } catch (resetErr) {
      workerLog.error(
        { resetErr, evidenceId: job.data.evidenceId },
        "Failed to reset evidence status after job failure"
      );
    }
  }
});

worker.on("error", (err) => {
  workerLog.error({ err }, "Worker error");
});

// ── Graceful shutdown ────────────────────────────────────────────────────────

async function shutdown(signal: string) {
  workerLog.info({ signal }, "Shutting down worker");
  await worker.close();
  await db.$disconnect();
  workerLog.info("Worker stopped cleanly");
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("uncaughtException", (err) => {
  workerLog.fatal({ err }, "Uncaught exception — exiting");
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  workerLog.fatal({ reason }, "Unhandled promise rejection — exiting");
  process.exit(1);
});

workerLog.info("Worker ready, listening for jobs");
