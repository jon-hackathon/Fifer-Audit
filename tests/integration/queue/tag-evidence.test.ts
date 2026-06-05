// tests/integration/queue/tag-evidence.test.ts
// Integration tests for the AI tagging job handler
// All external dependencies are mocked — no real DB or Claude calls

import { handleTagEvidenceJob } from "@/lib/queue/jobs/tag-evidence";
import { Job } from "bullmq";

// ── Mock factories — use inline jest.fn() to avoid hoisting issues ─────────

jest.mock("@/lib/db/client", () => ({
  db: {
    evidence: { update: jest.fn().mockResolvedValue({ id: "ev-1", status: "TAGGED" }) },
    evidenceTag: { upsert: jest.fn().mockResolvedValue({}) },
    $transaction: jest.fn().mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          evidenceTag: { upsert: jest.fn().mockResolvedValue({}) },
          evidence: { update: jest.fn().mockResolvedValue({}) },
        })
    ),
  },
}));

jest.mock("@/lib/db/audit", () => ({
  createAuditEntry: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/storage/local", () => ({
  readFile: jest.fn().mockResolvedValue(Buffer.from("test content")),
}));

jest.mock("@/lib/storage/extractor", () => ({
  extractTextContent: jest.fn().mockResolvedValue(
    "User account access control policy describes least privilege."
  ),
}));

jest.mock("@/lib/ai/client", () => ({
  getAnthropicClient: jest.fn().mockReturnValue({
    messages: { create: jest.fn() },
  }),
  AI_MODEL: "claude-sonnet-4-6",
}));

// ── Imports (after mocks) ────────────────────────────────────────────────────
import { getAnthropicClient } from "@/lib/ai/client";
import { readFile } from "@/lib/storage/local";

// ── Test helpers ─────────────────────────────────────────────────────────────

function makeJob(data: Record<string, unknown>): Job {
  return {
    id: "test-job-1",
    data,
    attemptsMade: 0,
    opts: { attempts: 3 },
    updateProgress: jest.fn().mockResolvedValue(undefined),
  } as unknown as Job;
}

function getMessagesCreateMock() {
  return (getAnthropicClient() as ReturnType<typeof getAnthropicClient>).messages.create as jest.Mock;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("handleTagEvidenceJob", () => {
  const jobData = {
    evidenceId: "ev-1",
    storagePath: "test-file.pdf",
    mimeType: "application/pdf",
    filename: "access-control-policy.pdf",
    systemName: "GSS Production",
    uploadedByName: "John Uploader",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Re-setup the db.$transaction after clearAllMocks
    const { db } = require("@/lib/db/client");
    db.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          evidenceTag: { upsert: jest.fn().mockResolvedValue({}) },
          evidence: { update: jest.fn().mockResolvedValue({}) },
        })
    );
    // Re-setup storage readFile
    (readFile as jest.Mock).mockResolvedValue(Buffer.from("test content"));
  });

  it("returns tags on success", async () => {
    getMessagesCreateMock().mockResolvedValue({
      content: [
        {
          type: "text",
          text: JSON.stringify([
            {
              family: "AC",
              controlIds: ["AC-2", "AC-3"],
              confidence: 0.95,
              rationale: "Policy governs access control.",
            },
          ]),
        },
      ],
      usage: {
        input_tokens: 1500,
        output_tokens: 100,
        cache_creation_input_tokens: 1200,
        cache_read_input_tokens: 0,
      },
    });

    const result = await handleTagEvidenceJob(makeJob(jobData));

    expect(result.tags).toHaveLength(1);
    expect(result.tags[0].family).toBe("AC");
    expect(result.modelUsed).toBe("claude-sonnet-4-6");
    expect(result.cacheCreationInputTokens).toBe(1200);
  });

  it("returns empty tags when Claude returns empty array", async () => {
    getMessagesCreateMock().mockResolvedValue({
      content: [{ type: "text", text: "[]" }],
      usage: {
        input_tokens: 1500,
        output_tokens: 10,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 1200,
      },
    });

    const result = await handleTagEvidenceJob(makeJob(jobData));
    expect(result.tags).toHaveLength(0);
    expect(result.cacheReadInputTokens).toBe(1200);
  });

  it("filters out invalid NIST family codes from Claude response", async () => {
    getMessagesCreateMock().mockResolvedValue({
      content: [
        {
          type: "text",
          text: JSON.stringify([
            { family: "FAKE", controlIds: ["FAKE-1"], confidence: 0.9, rationale: "Not real." },
            { family: "AU", controlIds: ["AU-2"], confidence: 0.85, rationale: "Audit logs." },
          ]),
        },
      ],
      usage: {
        input_tokens: 1500,
        output_tokens: 100,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
    });

    const result = await handleTagEvidenceJob(makeJob(jobData));
    expect(result.tags).toHaveLength(1);
    expect(result.tags[0].family).toBe("AU");
  });

  it("throws when file is not found in storage", async () => {
    (readFile as jest.Mock).mockResolvedValueOnce(null);

    await expect(handleTagEvidenceJob(makeJob(jobData))).rejects.toThrow(
      "File not found in storage"
    );
  });

  it("calls updateProgress at multiple checkpoints", async () => {
    getMessagesCreateMock().mockResolvedValue({
      content: [{ type: "text", text: "[]" }],
      usage: {
        input_tokens: 100,
        output_tokens: 10,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
    });

    const job = makeJob(jobData);
    await handleTagEvidenceJob(job);

    expect(job.updateProgress).toHaveBeenCalledWith(10);
    expect(job.updateProgress).toHaveBeenCalledWith(100);
  });
});
