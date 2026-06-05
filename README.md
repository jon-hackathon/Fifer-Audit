# Fifer Audit — Evidence Locker

A production-grade evidence management platform for FedRAMP/NIST 800-53 audit workflows. Upload compliance evidence (PDFs, images, documents), have Claude AI automatically tag it with relevant NIST 800-53 control families, and manage reviewer acceptance/rejection — all with a full audit trail.

Built for the CVP NextLabs hiring challenge (Challenge 1 — Evidence Locker).

---

## Table of Contents

1. [Quick Start](#quick-start)
2. [Architecture Overview](#architecture-overview)
3. [Data Flow](#data-flow)
4. [Database Schema](#database-schema)
5. [API Reference](#api-reference)
6. [Role-Based Access Control](#role-based-access-control)
7. [Deployment & Environments](#deployment--environments)
8. [CI/CD Pipeline](#cicd-pipeline)
9. [Observability](#observability)
10. [Testing](#testing)
11. [How I Used AI](#how-i-used-ai)
12. [Known Limitations](#known-limitations)
13. [Seeded Credentials](#seeded-credentials)

---

## Quick Start

### Option A — Docker Compose (recommended)

```bash
# 1. Copy and configure environment
cp .env.example .env
# Edit .env — set ANTHROPIC_API_KEY and change passwords

# 2. Start all services (postgres, redis, migrate, app, worker, swagger-ui)
docker compose up --build

# 3. Open the app
open http://localhost:3000          # Evidence Locker UI
open http://localhost:8080          # Swagger / OpenAPI docs
```

Login with any seeded user (see [Seeded Credentials](#seeded-credentials)).

### Option B — Local Dev Server

```bash
# Prerequisites: Node 20+, PostgreSQL 16, Redis 7

# 1. Install dependencies
npm install

# 2. Configure env
cp .env.example .env.local
# Edit .env.local — set DATABASE_URL, REDIS_URL, ANTHROPIC_API_KEY, NEXTAUTH_SECRET

# 3. Run migrations and seed
npx prisma migrate deploy
npx prisma db seed

# 4. Start Next.js dev server and worker in separate terminals
npm run dev
npm run worker
```

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                           Browser / Client                          │
│                                                                     │
│   Dashboard ──► Evidence List ──► Evidence Detail ──► Tag Review   │
└──────────────────────────────┬──────────────────────────────────────┘
                               │ HTTPS
┌──────────────────────────────▼──────────────────────────────────────┐
│                     Next.js 16 App Server                           │
│                                                                     │
│  ┌──────────────────┐   ┌──────────────────┐   ┌────────────────┐  │
│  │  Server Components│   │  Route Handlers  │   │   Middleware   │  │
│  │  (RSC, no JS)    │   │  /api/v1/*       │   │  (Edge Auth)   │  │
│  └────────┬─────────┘   └────────┬─────────┘   └───────┬────────┘  │
│           │                      │                      │           │
│           │              ┌───────▼────────┐             │           │
│           │              │  withRole() HOF│◄────────────┘           │
│           │              │  RBAC Enforcer │                         │
│           │              └───────┬────────┘                         │
└───────────┼──────────────────────┼─────────────────────────────────┘
            │                      │
┌───────────▼──────────────────────▼─────────────────────────────────┐
│                       Service Layer                                 │
│                                                                     │
│  ┌─────────────────┐   ┌─────────────────┐   ┌──────────────────┐  │
│  │  Prisma 7 ORM   │   │  BullMQ Queue   │   │  Local Storage   │  │
│  │  (PrismaPg)     │   │  tag-evidence   │   │  (file system)   │  │
│  └────────┬────────┘   └────────┬────────┘   └──────────────────┘  │
└───────────┼─────────────────────┼───────────────────────────────────┘
            │                     │
   ┌────────▼──────┐     ┌────────▼──────────────────────────────┐
   │  PostgreSQL   │     │              Redis                     │
   │     16        │     │  Job queue + BullMQ metadata          │
   └───────────────┘     └────────┬──────────────────────────────┘
                                  │ dequeues
                         ┌────────▼──────────────────────────────┐
                         │          Worker Process                │
                         │                                        │
                         │  1. Read file from storage             │
                         │  2. Extract text (pdf-parse/sharp)     │
                         │  3. Call Anthropic Claude              │
                         │     (with prompt caching)              │
                         │  4. Parse & validate NIST families     │
                         │  5. Upsert tags in $transaction        │
                         │  6. Write audit entry                  │
                         └────────────────────────────────────────┘
                                  │
                         ┌────────▼──────────────────────────────┐
                         │       Anthropic API                    │
                         │  claude-sonnet-4-6                     │
                         │  Prompt cache: NIST 800-53 system      │
                         │  prompt (~3,500 tokens, ephemeral)     │
                         └────────────────────────────────────────┘
```

### Key Design Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Background processing | BullMQ + Redis | Non-blocking uploads; retries on transient Claude API errors; horizontal scaling by adding worker replicas |
| AI prompt caching | Anthropic ephemeral cache | NIST system prompt is ~3,500 tokens and identical across all jobs; caching saves ~75% on input token costs |
| ORM | Prisma 7 + PrismaPg driver | Connection pooling via PgBouncer-compatible driver adapter; avoids `PrismaClient` per-request in serverless |
| Auth | NextAuth v5 JWT strategy | Stateless sessions; no DB round-trip per request; role embedded in JWT |
| RBAC | `withRole()` HOF at route level | Enforced at the boundary, not scattered in business logic; easy to audit |
| Observability | Pino structured JSON | Machine-parseable; fields include `jobId`, `evidenceId`, token counts; ready for ELK/Datadog ingestion |

---

## Data Flow

### Upload Flow

```
User (UPLOADER/REVIEWER/ADMIN)
  │
  ▼
POST /api/v1/upload
  │  validates: mime type, size ≤ 10 MB
  │  saves file to UPLOAD_DIR
  │  creates Evidence(status=PENDING)
  │  enqueues BullMQ job (jobId=tag-${evidenceId}, dedup by default)
  │
  ▼ returns 201 { evidenceId }
  │
  └──────────► Redis job queue ──────────────────────────────────────┐
                                                                     │
                                                               Worker pulls job
                                                                     │
                                                          Evidence.status = PROCESSING
                                                                     │
                                                          readFile(storagePath)
                                                                     │
                                                          extractTextContent(buffer, mimeType)
                                                          (pdf-parse for PDFs, toString for text)
                                                                     │
                                                          Anthropic messages.create()
                                                          system: NIST_SYSTEM_PROMPT [cached]
                                                          user:   document text + metadata
                                                                     │
                                                          parseTaggingResponse(raw)
                                                          filters invalid NIST families
                                                                     │
                                                          $transaction {
                                                            evidenceTag.upsert × N
                                                            evidence.update(status=TAGGED)
                                                          }
                                                                     │
                                                          createAuditEntry(EVIDENCE_TAGGED)
                                                                     │
                                                          ◄─── job complete ────────────────┘
```

### Review Flow

```
Reviewer/Admin
  │
  ▼
GET /api/v1/evidence/:id/tags
  │  returns list of EvidenceTags with family, controlIds, confidence, status
  │
  ▼
PATCH /api/v1/evidence/:id/tags
  │  body: { tagId, action: "ACCEPT" | "REJECT" }
  │  requires role: REVIEWER or ADMIN
  │  updates EvidenceTag.status
  │  if all tags accepted/rejected → Evidence.status = ACCEPTED/REJECTED
  │  createAuditEntry(TAG_ACCEPTED / TAG_REJECTED)
  │
  ▼ returns updated tag
```

---

## Database Schema

```
┌────────────────────────────────────────────────────────────────────┐
│ User                                                               │
│  id         String  PK                                            │
│  email      String  UNIQUE                                        │
│  name       String                                                │
│  role       UserRole  (UPLOADER | REVIEWER | ADMIN)              │
│  passwordHash String                                              │
│  createdAt  DateTime                                              │
│  updatedAt  DateTime                                              │
└──────────────────────┬─────────────────────────────────────────────┘
                       │ 1:N (uploadedBy)
┌──────────────────────▼─────────────────────────────────────────────┐
│ Evidence                                                           │
│  id            String   PK                                        │
│  filename      String                                             │
│  mimeType      String                                             │
│  sizeBytes     Int                                                │
│  storagePath   String                                             │
│  status        EvidenceStatus                                     │
│                (PENDING|PROCESSING|TAGGED|ACCEPTED|REJECTED)      │
│  uploadedById  String   FK → User.id  [Restrict]                 │
│  systemId      String?  FK → System.id [Restrict]                │
│  aiRawOutput   Json?    (raw Claude response, audit defensibility)│
│  createdAt     DateTime                                           │
│  updatedAt     DateTime                                           │
│                                                                   │
│  @@index([systemId, status])   ← dashboard aggregate queries     │
└──────┬──────────────────────────────────────────────────────────┬──┘
       │ 1:N                                                       │ N:1
       ▼                                                           ▼
┌────────────────────────────────┐   ┌──────────────────────────────┐
│ EvidenceTag                    │   │ System                       │
│  id          String  PK        │   │  id         String  PK       │
│  evidenceId  String  FK        │   │  name       String  UNIQUE   │
│  family      NistFamily        │   │  description String?         │
│              (AC|AU|AT|CM|...  │   │  createdAt  DateTime         │
│               20 NIST families)│   │  updatedAt  DateTime         │
│  controlIds  String[]          │   └──────────────────────────────┘
│  confidence  Float             │
│  rationale   String            │
│  status      TagStatus         │
│              (AI_SUGGESTED|    │
│               ACCEPTED|        │
│               REJECTED)        │
│  reviewedById String? FK→User  │
│  reviewedAt   DateTime?        │
│                                │
│  @@unique([evidenceId, family])│ ← idempotent upserts
└────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────┐
│ AuditEntry                                                       │
│  id         String   PK                                         │
│  action     AuditAction                                         │
│             (EVIDENCE_UPLOADED | EVIDENCE_TAGGED |              │
│              TAG_ACCEPTED | TAG_REJECTED |                       │
│              EVIDENCE_DOWNLOADED | USER_ROLE_CHANGED)           │
│  actorId    String   FK → User.id                               │
│  targetId   String   (evidenceId, userId, etc.)                 │
│  targetType String                                              │
│  meta       Json     (contextual details)                       │
│  ip         String?                                             │
│  createdAt  DateTime                                            │
└──────────────────────────────────────────────────────────────────┘
```

### Key Constraints

- `EvidenceTag @@unique([evidenceId, family])` — one tag per NIST family per evidence file; re-running the AI job is safe (upsert, not insert)
- `Evidence.uploadedById` uses `onDelete: Restrict` — users cannot be deleted while evidence exists
- `Evidence.systemId` is nullable — evidence can exist without a system assignment
- `EvidenceTag` uses `onDelete: Cascade` — deleting evidence removes all its tags

---

## API Reference

Full OpenAPI 3.1 spec lives in `docs/openapi.yaml`. Served by Swagger UI at `http://localhost:8080` when running via Docker Compose.

### Endpoints Summary

| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` | `/api/health` | — | Health check (DB + Redis status) |
| `POST` | `/api/auth/[...nextauth]` | — | NextAuth login/session |
| `POST` | `/api/v1/upload` | Any | Upload evidence file (max 10 MB) |
| `GET` | `/api/v1/evidence` | Any | List evidence (paginated, filterable) |
| `GET` | `/api/v1/evidence/:id` | Any | Get evidence detail with tags |
| `PATCH` | `/api/v1/evidence/:id` | REVIEWER, ADMIN | Update evidence status |
| `GET` | `/api/v1/evidence/:id/download` | Any | Download original file |
| `GET` | `/api/v1/evidence/:id/tags` | Any | List NIST tags for evidence |
| `PATCH` | `/api/v1/evidence/:id/tags` | REVIEWER, ADMIN | Accept or reject a tag |
| `GET` | `/api/v1/systems` | Any | List systems |
| `POST` | `/api/v1/systems` | ADMIN | Create system |
| `GET` | `/api/v1/systems/:id` | Any | Get system detail |
| `DELETE` | `/api/v1/systems/:id` | ADMIN | Delete system |
| `GET` | `/api/v1/audit` | REVIEWER, ADMIN | Query audit log |
| `GET` | `/api/v1/admin/users` | ADMIN | List all users |
| `PATCH` | `/api/v1/admin/users/:id` | ADMIN | Update user role |

---

## Role-Based Access Control

Three roles with strict hierarchy:

```
ADMIN (3) ──► can do everything
  │
REVIEWER (2) ──► can review and accept/reject tags
  │
UPLOADER (1) ──► can upload evidence and view own submissions
```

### Implementation

RBAC is enforced at the API boundary via `withRole()` HOF (`src/lib/auth/rbac.ts`):

```typescript
// Wrap any route handler — access requires REVIEWER or ADMIN role
export const PATCH = withRole("REVIEWER", "ADMIN")(async (req, { params, session }) => {
  // session.user.role is guaranteed to be REVIEWER or ADMIN here
});
```

Pure helpers (`src/lib/auth/permissions.ts`) are decoupled from the server runtime for testability:
- `hasRole(userRole, ...allowedRoles)` — exact role check
- `isAtLeast(userRole, minimumRole)` — hierarchical check

Role is embedded in the JWT at login via NextAuth `jwt` callback — no DB round-trip per request.

---

## Deployment & Environments

### Environment Variables

| Variable | Dev | Staging | Prod | Description |
|---|---|---|---|---|
| `DATABASE_URL` | localhost:5432 | managed PG | managed PG | Prisma connection string |
| `REDIS_URL` | localhost:6379 | managed Redis | managed Redis | BullMQ + health check |
| `NEXTAUTH_URL` | http://localhost:3000 | https://staging.example.com | https://app.example.com | Full public URL |
| `NEXTAUTH_SECRET` | any 32+ bytes | rotate per env | rotate per env | JWT signing secret |
| `ANTHROPIC_API_KEY` | real key | real key | real key | Claude API access |
| `UPLOAD_DIR` | /tmp/fifer-uploads | /data/uploads | /data/uploads | File storage path |
| `MAX_UPLOAD_BYTES` | 10485760 | 10485760 | 10485760 | 10 MB limit |
| `WORKER_CONCURRENCY` | 1 | 3 | 5 | Parallel AI jobs per worker |
| `LOG_LEVEL` | debug | info | info | Pino log level |
| `NODE_ENV` | development | production | production | Next.js mode |

### Docker Compose Services

```yaml
services:
  postgres      # PostgreSQL 16, healthcheck: pg_isready
  redis         # Redis 7 with password, healthcheck: redis-cli ping
  migrate       # One-shot: prisma migrate deploy + db seed
  app           # Next.js standalone, waits on migrate
  worker        # BullMQ worker, waits on migrate
  swagger-ui    # OpenAPI docs on :8080
```

Uploads volume is shared between `app` and `worker` — both need read access to the same files.

### Scaling the Worker

The worker process is stateless. To scale AI tagging horizontally:

```bash
docker compose up --scale worker=4
```

BullMQ ensures each job is processed by exactly one worker. Set `WORKER_CONCURRENCY=5` per replica for 20 parallel Claude API calls across 4 replicas.

### Production Recommendations

- Replace local file storage with S3/GCS — implement `src/lib/storage/s3.ts` with the same `readFile/writeFile` interface
- Use a connection pooler (PgBouncer or Neon) in front of PostgreSQL — the `PrismaPg` driver adapter is already connection-pool-ready
- Pin `WORKER_CONCURRENCY` to Anthropic rate limits (~60 RPM on Tier 1)
- Set `NEXTAUTH_SECRET` independently per environment via secrets manager

---

## CI/CD Pipeline

GitHub Actions (`.github/workflows/ci.yml`) runs 4 jobs in dependency order:

```
push/PR
  │
  ├──► lint-typecheck
  │      npm run lint (eslint)
  │      node_modules/.bin/tsc --noEmit
  │
  └──► test  (depends on: lint-typecheck)
         services: postgres:16, redis:7
         npx prisma migrate deploy
         npm test -- --coverage
         │
         └──► docker-build  (depends on: test)
                docker build -f docker/Dockerfile.app .
                docker build -f docker/Dockerfile.worker .
                │
                └──► e2e  (PR to main only, depends on: docker-build)
                       docker compose up -d
                       npx playwright test
                       docker compose down
```

- `concurrency: cancel-in-progress: true` — superseded pushes cancel in-flight runs
- Coverage thresholds: ≥50% lines and functions in `src/lib/**` and `src/app/api/**`
- E2E runs only on PRs targeting `main` to avoid double-running on merge commits

---

## Observability

### Structured Logging (Pino)

All logs are JSON in production, pretty-printed in development. Every log line includes:

```json
{
  "level": 30,
  "time": 1780000000000,
  "service": "fifer-audit",
  "env": "production",
  "version": "1.0.0",
  "jobId": "tag-ev-abc123",
  "evidenceId": "ev-abc123",
  "filename": "access-control-policy.pdf",
  "model": "claude-sonnet-4-6",
  "inputTokens": 4800,
  "outputTokens": 312,
  "cacheCreationInputTokens": 3521,
  "cacheReadInputTokens": 0,
  "cacheHit": false,
  "msg": "Claude API call complete"
}
```

Sensitive fields (`password`, `passwordHash`, `authorization`) are redacted via Pino's `redact` option.

### Health Check

`GET /api/health` returns:

```json
{
  "status": "ok",
  "timestamp": "2026-06-05T00:00:00.000Z",
  "version": "1.0.0",
  "checks": {
    "database": { "status": "ok", "latencyMs": 4 },
    "redis":    { "status": "ok", "latencyMs": 1 }
  }
}
```

Returns HTTP 503 if either dependency fails. Ready for use as a Kubernetes liveness probe.

### Audit Trail

Every significant action writes an `AuditEntry`:
- `EVIDENCE_UPLOADED` — who, what file, system, IP
- `EVIDENCE_TAGGED` — AI model, token usage, tag counts
- `TAG_ACCEPTED` / `TAG_REJECTED` — reviewer, timestamp
- `EVIDENCE_DOWNLOADED` — who downloaded, when
- `USER_ROLE_CHANGED` — admin, old role, new role

Queryable via `GET /api/v1/audit` (REVIEWER+ role).

---

## Testing

```bash
# Run all tests
npm test

# Run with coverage
npm test -- --coverage

# Run only unit tests
npm test -- tests/unit/

# Run only integration tests
npm test -- tests/integration/

# Run in watch mode
npm test -- --watch
```

### Test Suite Structure

```
tests/
├── unit/
│   ├── lib/
│   │   ├── nist-tagging.test.ts     # Prompt structure, caching, parsing
│   │   ├── rbac.test.ts             # ROLE_LEVELS, hasRole(), isAtLeast()
│   │   └── errors.test.ts           # AppError subclasses, toErrorResponse()
│   └── components/
│       ├── StatusBadge.test.tsx     # JSX rendering, aria-labels, spinners
│       └── TagBadge.test.tsx        # Color classes, status overlays
└── integration/
    └── queue/
        └── tag-evidence.test.ts     # Full job handler (all deps mocked)
```

**51 tests, 7 suites, all passing.**

Key test design choices:
- Component tests use `/** @jest-environment jsdom */` docblock — runs in jsdom while lib tests stay in Node
- Integration test mocks are all inline `jest.fn()` factories to avoid jest hoisting issues
- `db.$transaction` mock is re-initialized in `beforeEach` after `jest.clearAllMocks()` to prevent state leakage

---

## How I Used AI

Claude was used extensively throughout this project, in two distinct modes:

### As a Development Partner

I used Claude (claude-sonnet-4-6 via Claude Code CLI) to:

- **Bootstrap and scaffold** — generated initial Next.js project structure, Prisma schema, and Docker configuration, then refined each iteratively
- **Debug complex errors** — Prisma 7's breaking change (driver adapter requirement), BullMQ's ioredis version conflicts, and `@base-ui/react`'s lack of `asChild` support were all diagnosed and fixed through conversation
- **Architecture tradeoffs** — discussed prompt caching strategy (ephemeral vs. persistent), connection pooling approach, and RBAC implementation patterns before settling on the current design
- **Test design** — worked through the jest mock hoisting problem and per-file `@jest-environment` docblock approach

### As a Feature (the AI tagging pipeline)

The core feature of this application is Claude performing NIST 800-53 control tagging:

- **System prompt** (`src/lib/ai/prompts/nist-tagging.ts`) — ~3,500 token prompt covering all 20 NIST 800-53 families, marked with `cache_control: { type: "ephemeral" }` to save on repeat calls
- **Structured output** — Claude returns JSON array `[{ family, controlIds, confidence, rationale }]`; invalid family codes are filtered post-parse
- **Prompt caching economics** — with ephemeral caching, the first call pays full price but subsequent calls for different files save ~75% on the 3,500-token system prompt

---

## Known Limitations

1. **Local file storage only** — `src/lib/storage/local.ts` writes to the local filesystem. In a multi-instance deployment, all instances must share the same `UPLOAD_DIR` (NFS, EFS, etc.) or this must be swapped for S3.

2. **PDF text extraction is best-effort** — `pdf-parse` handles text-based PDFs well but fails silently on scanned documents (images). A production system would add OCR (AWS Textract, Google Document AI) as a fallback.

3. **No real-time push** — the Evidence detail page polls every 10 seconds to detect `PROCESSING → TAGGED` transitions. A WebSocket or SSE channel would give instant updates.

4. **No rate limiting on uploads** — the upload endpoint has no per-user rate limit. In production, add middleware-level rate limiting (e.g., `upstash/ratelimit` with Redis).

5. **Worker is a single process** — the included `worker/index.ts` is a single Node process. For high throughput, run multiple replicas behind a shared Redis instance and tune `WORKER_CONCURRENCY`.

6. **E2E tests are stubs** — the Playwright configuration exists but test files under `tests/e2e/` cover only the happy-path login flow. Full coverage of the upload → tag → review workflow would require additional test authoring.

7. **Password hashing uses bcrypt rounds=10** — appropriate for most threat models; increase rounds for higher security requirements at the cost of login latency.

---

## Seeded Credentials

After running migrations + seed (`npx prisma db seed` or via Docker Compose `migrate` service):

| Role | Email | Password |
|---|---|---|
| ADMIN | admin@fifer.gov | Admin123! |
| REVIEWER | reviewer@fifer.gov | Review123! |
| UPLOADER | uploader@fifer.gov | Upload123! |

Two systems are pre-created: **GSS Production** and **DEV Environment**, with 7 evidence items in various states for demonstration.

---

## Project Structure

```
fifer-audit-app/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── (auth)/             # Login page (unauthenticated layout)
│   │   ├── (protected)/        # Authenticated layout with nav
│   │   ├── api/
│   │   │   ├── health/         # Health check endpoint
│   │   │   └── v1/             # REST API (evidence, upload, systems, audit, admin)
│   │   ├── dashboard/          # Summary dashboard
│   │   ├── evidence/           # Evidence list + detail pages
│   │   └── systems/            # Systems management
│   ├── components/
│   │   ├── evidence/           # EvidenceTable, StatusBadge, TagBadge, UploadForm
│   │   └── ui/                 # shadcn/ui component library
│   └── lib/
│       ├── ai/                 # Anthropic client + NIST tagging prompt
│       ├── auth/               # NextAuth config, RBAC, permissions
│       ├── db/                 # Prisma client singleton, audit helper
│       ├── logger.ts           # Pino structured logger
│       ├── queue/              # BullMQ client + tag-evidence job handler
│       └── storage/            # File read/write + text extractor
├── worker/
│   └── index.ts                # Standalone BullMQ worker process
├── prisma/
│   ├── schema.prisma           # DB schema (models, enums, indexes)
│   ├── prisma.config.ts        # Prisma 7 datasource config (URL here, not schema)
│   └── seed.ts                 # Dev/staging seed data
├── tests/
│   ├── unit/                   # Pure unit tests (no I/O)
│   ├── integration/            # Mocked-dependency integration tests
│   └── e2e/                    # Playwright end-to-end tests
├── docker/
│   ├── Dockerfile.app          # Multi-stage Next.js standalone build
│   └── Dockerfile.worker       # Worker process image
├── docs/
│   └── openapi.yaml            # OpenAPI 3.1 specification
├── .github/workflows/ci.yml    # GitHub Actions CI pipeline
├── docker-compose.yml          # Local full-stack environment
└── .env.example                # Environment variable documentation
```
