// src/lib/storage/local.ts
// Local filesystem storage adapter — swap this for an S3 adapter in production
// The interface is designed so callers don't know whether they're hitting disk or cloud.

import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "/tmp/fifer-uploads";

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "text/csv",
  "application/vnd.ms-excel",
] as const;

const MAX_SIZE_BYTES = parseInt(process.env.MAX_UPLOAD_BYTES ?? "10485760", 10); // 10MB

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export function isAllowedMimeType(mimeType: string): mimeType is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function getMaxUploadBytes(): number {
  return MAX_SIZE_BYTES;
}

/**
 * Ensures the upload directory exists (called once at startup).
 */
export async function ensureUploadDir(): Promise<void> {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

/**
 * Saves a file buffer to disk with a unique, collision-resistant filename.
 * Returns the relative storage path (used as the DB record key).
 */
export async function saveFile(
  buffer: Buffer,
  originalFilename: string,
  mimeType: string
): Promise<{ storagePath: string; absolutePath: string }> {
  await ensureUploadDir();

  const ext = path.extname(originalFilename) || mimeTypeToExt(mimeType);
  const uid = crypto.randomBytes(16).toString("hex");
  const filename = `${Date.now()}-${uid}${ext}`;
  const absolutePath = path.join(UPLOAD_DIR, filename);
  const storagePath = filename; // relative — makes Docker volume mounts portable

  await fs.writeFile(absolutePath, buffer);
  return { storagePath, absolutePath };
}

/**
 * Reads a file by its storage path. Returns null if not found.
 */
export async function readFile(storagePath: string): Promise<Buffer | null> {
  try {
    const absolutePath = path.join(UPLOAD_DIR, storagePath);
    return await fs.readFile(absolutePath);
  } catch {
    return null;
  }
}

/**
 * Deletes a file by its storage path. No-ops if file doesn't exist.
 */
export async function deleteFile(storagePath: string): Promise<void> {
  try {
    const absolutePath = path.join(UPLOAD_DIR, storagePath);
    await fs.unlink(absolutePath);
  } catch {
    // File already gone — not an error
  }
}

/**
 * Returns the absolute path for a given storage path (used for streaming responses).
 */
export function getAbsolutePath(storagePath: string): string {
  return path.join(UPLOAD_DIR, storagePath);
}

function mimeTypeToExt(mimeType: string): string {
  const map: Record<string, string> = {
    "application/pdf": ".pdf",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "text/csv": ".csv",
    "application/vnd.ms-excel": ".csv",
  };
  return map[mimeType] ?? "";
}
