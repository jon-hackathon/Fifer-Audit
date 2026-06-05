// src/lib/logger.ts
// Structured JSON logger (Pino) — dev uses pino-pretty, prod emits raw JSON

import pino from "pino";

const isDev = process.env.NODE_ENV === "development";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isDev ? "debug" : "info"),
  base: {
    service: "fifer-audit",
    env: process.env.NODE_ENV ?? "development",
    version: process.env.APP_VERSION ?? "dev",
  },
  // pino-pretty for dev readability; raw JSON in prod for log aggregator ingestion
  transport: isDev
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "HH:MM:ss",
          ignore: "pid,hostname",
        },
      }
    : undefined,
  // Redact sensitive fields from any log line automatically
  redact: {
    paths: ["*.password", "*.passwordHash", "*.token", "*.secret"],
    censor: "[REDACTED]",
  },
  serializers: {
    err: pino.stdSerializers.err,
    req: pino.stdSerializers.req,
    res: pino.stdSerializers.res,
  },
});

export type Logger = typeof logger;
