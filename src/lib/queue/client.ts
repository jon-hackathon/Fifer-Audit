// src/lib/queue/client.ts
// BullMQ queue + QueueEvents client initialization
//
// BullMQ bundles its own ioredis internally. Passing a URL string (not an ioredis instance)
// avoids type conflicts between the top-level ioredis and BullMQ's internal copy.

import { Queue, QueueEvents } from "bullmq";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

// Parse the Redis URL into BullMQ ConnectionOptions
// BullMQ expects { host, port, password } or a URL string via `url` option
function getRedisConnectionOptions() {
  try {
    const url = new URL(REDIS_URL);
    return {
      host: url.hostname,
      port: parseInt(url.port || "6379", 10),
      password: url.password || undefined,
      db: url.pathname ? parseInt(url.pathname.slice(1) || "0", 10) : 0,
      maxRetriesPerRequest: null as null, // Required by BullMQ
    };
  } catch {
    // Fallback for simple host:port strings
    return {
      host: "localhost",
      port: 6379,
      maxRetriesPerRequest: null as null,
    };
  }
}

export const QUEUE_NAMES = {
  EVIDENCE_TAGGING: "evidence-tagging",
  EVIDENCE_TAGGING_DLQ: "evidence-tagging-dlq",
} as const;

// The main queue — used by the web app to enqueue jobs
let _evidenceTaggingQueue: Queue | null = null;

export function getEvidenceTaggingQueue(): Queue {
  if (!_evidenceTaggingQueue) {
    _evidenceTaggingQueue = new Queue(QUEUE_NAMES.EVIDENCE_TAGGING, {
      connection: getRedisConnectionOptions(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000, // 5s → 10s → 20s
        },
        // Keep completed jobs for 7 days (compliance audit trail)
        removeOnComplete: { count: 1000, age: 60 * 60 * 24 * 7 },
        // Never auto-remove failed jobs — DLQ worker handles them
        removeOnFail: false,
      },
    });
  }
  return _evidenceTaggingQueue;
}

// QueueEvents — lets the web app listen for job completion
let _queueEvents: QueueEvents | null = null;

export function getQueueEvents(): QueueEvents {
  if (!_queueEvents) {
    _queueEvents = new QueueEvents(QUEUE_NAMES.EVIDENCE_TAGGING, {
      connection: getRedisConnectionOptions(),
    });
  }
  return _queueEvents;
}

// Standalone Redis connection for health checks (uses ioredis directly)
import IORedis from "ioredis";

let _healthRedis: IORedis | null = null;

export function getRedisConnection(): IORedis {
  if (!_healthRedis) {
    _healthRedis = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    _healthRedis.on("error", (err: Error) => {
      // Don't crash — health check will report degraded
      if (process.env.NODE_ENV !== "test") {
        console.error("[redis] Connection error", err.message);
      }
    });
  }
  return _healthRedis;
}
