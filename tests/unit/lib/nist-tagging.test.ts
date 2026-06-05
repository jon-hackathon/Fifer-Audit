// tests/unit/lib/nist-tagging.test.ts
// Unit tests for the NIST tagging prompt builder and response parser

import {
  buildTaggingMessages,
  parseTaggingResponse,
  NIST_SYSTEM_PROMPT,
} from "@/lib/ai/prompts/nist-tagging";

describe("NIST_SYSTEM_PROMPT", () => {
  it("contains all 20 NIST 800-53 family codes", () => {
    const requiredFamilies = [
      "AC", "AU", "AT", "CM", "CP", "IA", "IR", "MA", "MP", "PE",
      "PL", "PM", "PS", "PT", "RA", "CA", "SC", "SI", "SA", "SR",
    ];
    for (const family of requiredFamilies) {
      expect(NIST_SYSTEM_PROMPT).toContain(family);
    }
  });

  it("includes JSON output schema", () => {
    expect(NIST_SYSTEM_PROMPT).toContain('"family"');
    expect(NIST_SYSTEM_PROMPT).toContain('"confidence"');
    expect(NIST_SYSTEM_PROMPT).toContain('"rationale"');
    expect(NIST_SYSTEM_PROMPT).toContain('"controlIds"');
  });

  it("is at least 1024 tokens (required for Anthropic prompt caching)", () => {
    // Rough token estimate: ~4 chars per token
    const estimatedTokens = NIST_SYSTEM_PROMPT.length / 4;
    expect(estimatedTokens).toBeGreaterThan(1024);
  });
});

describe("buildTaggingMessages", () => {
  const testInput = {
    filename: "access-policy.pdf",
    mimeType: "application/pdf",
    textContent: "This document describes access control policies for user account management.",
    systemName: "GSS Production",
  };

  it("returns a messages array with one user message", () => {
    const messages = buildTaggingMessages(testInput);
    expect(messages).toHaveLength(1);
    expect(messages[0].role).toBe("user");
  });

  it("includes system name in the dynamic content block", () => {
    const messages = buildTaggingMessages(testInput);
    const content = messages[0].content as Array<{ type: string; text: string }>;
    const dynamicBlock = content.find(
      (c) => c.type === "text" && c.text.includes("GSS Production")
    );
    expect(dynamicBlock).toBeDefined();
    expect(dynamicBlock!.text).toContain("access-policy.pdf");
  });

  it("sets cache_control on the static system prompt block", () => {
    const messages = buildTaggingMessages(testInput);
    const content = messages[0].content as Array<{ type: string; cache_control?: unknown }>;
    const cachedBlock = content.find((c) => c.cache_control !== undefined);
    expect(cachedBlock).toBeDefined();
    expect(cachedBlock!.cache_control).toEqual({ type: "ephemeral" });
  });

  it("truncates extremely long text content to 12000 chars", () => {
    const longContent = "x".repeat(20000);
    const messages = buildTaggingMessages({ ...testInput, textContent: longContent });
    const content = messages[0].content as Array<{ type: string; text: string }>;
    const dynamicBlock = content.find(
      (c) => c.type === "text" && c.text.includes("[Content truncated")
    );
    expect(dynamicBlock).toBeDefined();
  });
});

describe("parseTaggingResponse", () => {
  it("parses valid JSON array", () => {
    const json = JSON.stringify([
      {
        family: "AC",
        controlIds: ["AC-2", "AC-3"],
        confidence: 0.95,
        rationale: "Describes user access management.",
      },
    ]);
    const result = parseTaggingResponse(json);
    expect(result).toHaveLength(1);
    expect(result[0].family).toBe("AC");
    expect(result[0].confidence).toBe(0.95);
  });

  it("handles JSON wrapped in markdown code fences", () => {
    const wrapped = "```json\n[{\"family\":\"AU\",\"controlIds\":[\"AU-2\"],\"confidence\":0.88,\"rationale\":\"Audit logs.\"}]\n```";
    const result = parseTaggingResponse(wrapped);
    expect(result).toHaveLength(1);
    expect(result[0].family).toBe("AU");
  });

  it("returns empty array for invalid JSON", () => {
    const result = parseTaggingResponse("this is not json");
    expect(result).toEqual([]);
  });

  it("returns empty array for empty array response", () => {
    const result = parseTaggingResponse("[]");
    expect(result).toEqual([]);
  });

  it("filters out objects missing required fields", () => {
    const json = JSON.stringify([
      { family: "AC", controlIds: [], confidence: 0.9 }, // missing rationale
      { family: "AU", controlIds: ["AU-2"], confidence: 0.8, rationale: "Valid." },
    ]);
    const result = parseTaggingResponse(json);
    expect(result).toHaveLength(1);
    expect(result[0].family).toBe("AU");
  });

  it("returns empty array when response is a non-array object", () => {
    const result = parseTaggingResponse('{"family": "AC"}');
    expect(result).toEqual([]);
  });
});
