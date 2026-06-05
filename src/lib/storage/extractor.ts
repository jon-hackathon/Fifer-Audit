// src/lib/storage/extractor.ts
// Text extraction from uploaded files — feeds into the Claude tagging prompt

import { logger } from "@/lib/logger";

/**
 * Extracts readable text from a file buffer based on its MIME type.
 * Gracefully degrades — if extraction fails, returns a fallback description.
 */
export async function extractTextContent(
  buffer: Buffer,
  mimeType: string,
  filename: string
): Promise<string> {
  try {
    if (mimeType === "application/pdf") {
      return await extractPdf(buffer);
    }

    if (mimeType === "text/csv" || mimeType === "application/vnd.ms-excel") {
      return extractCsv(buffer);
    }

    if (mimeType === "image/png" || mimeType === "image/jpeg" || mimeType === "image/jpg") {
      // For images, return a placeholder — Claude will use filename + mime type context
      // In production, swap with an OCR service or pass as base64 to Claude vision
      return `[Image file: ${filename}. MIME type: ${mimeType}. Content is visual — assess based on filename and system context.]`;
    }

    return `[Binary file: ${filename}. MIME type: ${mimeType}.]`;
  } catch (err) {
    logger.warn({ err, filename, mimeType }, "Text extraction failed, using fallback");
    return `[Could not extract text from ${filename} (${mimeType}). Assess based on filename and system context.]`;
  }
}

async function extractPdf(buffer: Buffer): Promise<string> {
  // Dynamic import avoids loading pdf-parse in the web process (worker-only dependency)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pdfParse = require("pdf-parse") as (buf: Buffer) => Promise<{ text: string }>;
  const result = await pdfParse(buffer);
  const text = result.text?.trim() ?? "";

  if (!text) {
    return "[PDF file with no extractable text — may be scanned/image-based.]";
  }

  // Limit to first 15000 chars — enough context without blowing up the prompt
  return text.slice(0, 15000);
}

function extractCsv(buffer: Buffer): string {
  const content = buffer.toString("utf-8");
  // Return first 8000 chars — typically enough for headers + sample rows
  return content.slice(0, 8000);
}
