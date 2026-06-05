// tests/unit/lib/errors.test.ts
// Unit tests for typed error classes

import {
  AppError,
  NotFoundError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  FileTooLargeError,
  InvalidMimeTypeError,
  toErrorResponse,
} from "@/lib/errors";

describe("AppError", () => {
  it("sets correct properties", () => {
    const err = new AppError("Test error", "TEST_CODE", 418);
    expect(err.message).toBe("Test error");
    expect(err.code).toBe("TEST_CODE");
    expect(err.statusCode).toBe(418);
  });

  it("toResponse includes code and message", () => {
    const err = new AppError("Test", "CODE", 400, { field: "value" });
    const response = err.toResponse();
    expect(response.error).toBe("CODE");
    expect(response.message).toBe("Test");
    expect(response.details).toEqual({ field: "value" });
  });
});

describe("NotFoundError", () => {
  it("has 404 status code", () => {
    const err = new NotFoundError("Evidence", "cld123");
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe("NOT_FOUND");
    expect(err.message).toContain("Evidence");
    expect(err.message).toContain("cld123");
  });
});

describe("ValidationError", () => {
  it("has 400 status code", () => {
    const err = new ValidationError("Invalid input");
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe("VALIDATION_ERROR");
  });
});

describe("UnauthorizedError", () => {
  it("has 401 status code", () => {
    const err = new UnauthorizedError();
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe("UNAUTHORIZED");
  });
});

describe("ForbiddenError", () => {
  it("has 403 status code", () => {
    const err = new ForbiddenError();
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe("FORBIDDEN");
  });
});

describe("FileTooLargeError", () => {
  it("has 400 status code and includes limit in message", () => {
    const err = new FileTooLargeError(10485760);
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe("FILE_TOO_LARGE");
    expect(err.message).toContain("10485760");
  });
});

describe("InvalidMimeTypeError", () => {
  it("has 400 status code and includes mime type in message", () => {
    const err = new InvalidMimeTypeError("application/exe", ["application/pdf"]);
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe("INVALID_MIME_TYPE");
    expect(err.message).toContain("application/exe");
  });
});

describe("toErrorResponse", () => {
  it("returns JSON response with correct status for AppError", async () => {
    const err = new NotFoundError("Evidence", "abc");
    const response = toErrorResponse(err);
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body.error).toBe("NOT_FOUND");
  });

  it("returns 500 for unknown errors", async () => {
    const response = toErrorResponse(new Error("unexpected"));
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error).toBe("INTERNAL_ERROR");
  });

  it("handles non-Error thrown values", async () => {
    const response = toErrorResponse("just a string error");
    expect(response.status).toBe(500);
  });
});
