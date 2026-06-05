// src/lib/errors.ts
// Typed application error hierarchy — maps business errors to HTTP status codes

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number = 500,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }

  toResponse() {
    return {
      error: this.code,
      message: this.message,
      ...(this.details ? { details: this.details } : {}),
    };
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super(`${resource} not found: ${id}`, "NOT_FOUND", 404);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, "VALIDATION_ERROR", 400, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, "UNAUTHORIZED", 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Insufficient permissions") {
    super(message, "FORBIDDEN", 403);
  }
}

export class FileTooLargeError extends AppError {
  constructor(maxBytes: number) {
    super(
      `File exceeds maximum allowed size of ${maxBytes} bytes`,
      "FILE_TOO_LARGE",
      400
    );
  }
}

export class InvalidMimeTypeError extends AppError {
  constructor(mimeType: string, allowed: string[]) {
    super(
      `File type ${mimeType} is not allowed. Accepted types: ${allowed.join(", ")}`,
      "INVALID_MIME_TYPE",
      400
    );
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, "CONFLICT", 409);
  }
}

/**
 * Wraps any caught value into a typed Response.
 * Use in every API route catch block.
 */
export function toErrorResponse(err: unknown): Response {
  if (err instanceof AppError) {
    return Response.json(err.toResponse(), { status: err.statusCode });
  }
  const message =
    err instanceof Error ? err.message : "An unexpected error occurred";
  console.error("[unhandled]", err);
  return Response.json({ error: "INTERNAL_ERROR", message }, { status: 500 });
}
