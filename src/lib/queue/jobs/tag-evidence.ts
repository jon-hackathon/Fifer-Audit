// src/lib/queue/jobs/tag-evidence.ts
// BullMQ job handler — runs in the worker process, calls Claude, writes tags to DB

import { Job } from "bullmq";
import { NistFamily, Prisma } from "@prisma/client";
import { db } from "@/lib/db/client";
import { createAuditEntry } from "@/lib/db/audit";
import { getAnthropicClient, AI_MODEL } from "@/lib/ai/client";
import {
  buildTaggingMessages,
  parseTaggingResponse,
  TagSuggestion,
} from "@/lib/ai/prompts/nist-tagging";
import { readFile } from "@/lib/storage/local";
import { logger } from "@/lib/logger";
import { extractTextContent } from "@/lib/storage/extractor";

export interface TagEvidenceJobData {
  evidenceId: string;
  storagePath: string;
  mimeType: string;
  filename: string;
  systemName: string;
  uploadedByName: string;
}

export interface TagEvidenceJobResult {
  tags: TagSuggestion[];
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
}

const VALID_NIST_FAMILIES = new Set<string>([
  "AC", "AU", "AT", "CM", "CP", "IA", "IR", "MA", "MP", "PE",
  "PL", "PM", "PS", "PT", "RA", "CA", "SC", "SI", "SA", "SR",
]);

/**
 * Core job handler — processes a single evidence tagging request.
 * Called by the BullMQ Worker in worker/index.ts.
 */
export async function handleTagEvidenceJob(
  job: Job<TagEvidenceJobData, TagEvidenceJobResult>
): Promise<TagEvidenceJobResult> {
  const { evidenceId, storagePath, mimeType, filename, systemName } = job.data;
  const jobLog = logger.child({ jobId: job.id, evidenceId, filename });

  jobLog.info({ attempt: job.attemptsMade + 1 }, "Starting evidence tagging job");

  // ── Step 1: Mark evidence as PROCESSING ────────────────────────────────────
  await db.evidence.update({
    where: { id: evidenceId },
    data: { status: "PROCESSING" },
  });
  await job.updateProgress(10);

  // ── Step 2: Read file from storage ─────────────────────────────────────────
  const fileBuffer = await readFile(storagePath);
  if (!fileBuffer) {
    throw new Error(`File not found in storage: ${storagePath}`);
  }
  await job.updateProgress(20);

  // ── Step 3: Extract text content for Claude ─────────────────────────────────
  const textContent = await extractTextContent(fileBuffer, mimeType, filename);
  await job.updateProgress(40);

  // ── Step 4: Call Claude with prompt caching on NIST system prompt ───────────
  const client = getAnthropicClient();
  const messages = buildTaggingMessages({
    filename,
    mimeType,
    textContent,
    systemName,
  });

  jobLog.debug("Calling Anthropic API for NIST tagging");

  const response = await client.messages.create({
    model: AI_MODEL,
    max_tokens: 1024,
    messages,
  });

  await job.updateProgress(70);

  // ── Step 5: Extract usage metrics (cache hit detection) ────────────────────
  const usage = response.usage as {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };

  const cacheCreationInputTokens = usage.cache_creation_input_tokens ?? 0;
  const cacheReadInputTokens = usage.cache_read_input_tokens ?? 0;
  const cacheHit = cacheReadInputTokens > 0;

  jobLog.info(
    {
      model: AI_MODEL,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cacheCreationInputTokens,
      cacheReadInputTokens,
      cacheHit,
    },
    "Claude API call complete"
  );

  // ── Step 6: Parse and validate the response ─────────────────────────────────
  const rawContent = response.content[0];
  const rawText = rawContent.type === "text" ? rawContent.text : "";
  const suggestions = parseTaggingResponse(rawText);

  // Filter out any families not in the valid NIST list (Claude hallucination guard)
  const validSuggestions = suggestions.filter((s) =>
    VALID_NIST_FAMILIES.has(s.family.toUpperCase())
  );

  jobLog.info({ tagsFound: validSuggestions.length }, "Parsed tag suggestions");
  await job.updateProgress(80);

  // ── Step 7: Write tags to DB (upsert — handles job retries gracefully) ──────
  await db.$transaction(async (tx) => {
    for (const suggestion of validSuggestions) {
      await tx.evidenceTag.upsert({
        where: {
          evidenceId_family: {
            evidenceId,
            family: suggestion.family.toUpperCase() as NistFamily,
          },
        },
        create: {
          evidenceId,
          family: suggestion.family.toUpperCase() as NistFamily,
          controlIds: suggestion.controlIds,
          confidence: Math.min(1, Math.max(0, suggestion.confidence)),
          rationale: suggestion.rationale,
          status: "AI_SUGGESTED",
        },
        update: {
          controlIds: suggestion.controlIds,
          confidence: Math.min(1, Math.max(0, suggestion.confidence)),
          rationale: suggestion.rationale,
          status: "AI_SUGGESTED",
        },
      });
    }

    // Update evidence status to TAGGED and store raw AI output for audit trail
    await tx.evidence.update({
      where: { id: evidenceId },
      data: {
        status: "TAGGED",
        aiRawOutput: {
          model: AI_MODEL,
          rawText,
          suggestions: validSuggestions as unknown as Prisma.InputJsonValue,
          usage: {
            inputTokens: usage.input_tokens,
            outputTokens: usage.output_tokens,
            cacheCreationInputTokens,
            cacheReadInputTokens,
          },
          processedAt: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
    });
  });

  await job.updateProgress(90);

  // ── Step 8: Write audit entry ───────────────────────────────────────────────
  await createAuditEntry({
    action: "TAG_AI_ASSIGNED",
    evidenceId,
    meta: {
      jobId: job.id,
      tagsAssigned: validSuggestions.length,
      families: validSuggestions.map((s) => s.family),
      model: AI_MODEL,
      cacheHit,
    },
  });

  await job.updateProgress(100);

  jobLog.info(
    { tagsAssigned: validSuggestions.length },
    "Evidence tagging job completed"
  );

  return {
    tags: validSuggestions,
    modelUsed: AI_MODEL,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheCreationInputTokens,
    cacheReadInputTokens,
  };
}
