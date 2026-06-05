// src/lib/ai/client.ts
// Anthropic SDK singleton with prompt caching configuration

import Anthropic from "@anthropic-ai/sdk";

let _client: Anthropic | null = null;

export function getAnthropicClient(): Anthropic {
  if (!_client) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error("ANTHROPIC_API_KEY environment variable is required");
    }
    _client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      // Default headers for observability — helps correlate API calls to app traces
      defaultHeaders: {
        "X-App-Service": "fifer-audit",
        "X-App-Version": process.env.APP_VERSION ?? "dev",
      },
    });
  }
  return _client;
}

export const AI_MODEL = "claude-sonnet-4-6" as const;
