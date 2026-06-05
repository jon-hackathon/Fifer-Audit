// tests/integration/api/health.test.ts
// Integration test for the health endpoint

import { GET } from "@/app/api/health/route";

// Mock the DB and Redis clients so health check doesn't need real connections
jest.mock("@/lib/db/client", () => ({
  db: {
    $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
  },
}));

jest.mock("@/lib/queue/client", () => ({
  getRedisConnection: jest.fn().mockReturnValue({
    ping: jest.fn().mockResolvedValue("PONG"),
  }),
  getEvidenceTaggingQueue: jest.fn().mockReturnValue({
    getWaitingCount: jest.fn().mockResolvedValue(0),
    getActiveCount: jest.fn().mockResolvedValue(0),
    getFailedCount: jest.fn().mockResolvedValue(0),
  }),
}));

describe("GET /api/health", () => {
  it("returns 200 with status ok when all checks pass", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.status).toBe("ok");
    expect(body.checks.db).toBe("ok");
    expect(body.checks.redis).toBe("ok");
    expect(body.timestamp).toBeDefined();
  });

  it("returns 503 when DB is degraded", async () => {
    const { db } = await import("@/lib/db/client");
    (db.$queryRaw as jest.Mock).mockRejectedValueOnce(new Error("Connection refused"));

    const response = await GET();
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.status).toBe("degraded");
    expect(body.checks.db).toBe("degraded");
  });
});
