// prisma/seed.ts
// Realistic seed data — reviewers can log in immediately and see meaningful data
//
// Seeded credentials (documented in README):
//   admin@fifer.gov   / Admin123!    (ADMIN)
//   reviewer@fifer.gov / Review123!  (REVIEWER)
//   uploader@fifer.gov / Upload123!  (UPLOADER)

import { PrismaClient, EvidenceStatus, TagStatus, NistFamily, AuditAction } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

async function main() {
  console.log("Seeding database…");

  // ── Users ──────────────────────────────────────────────────────────────────
  const [adminUser, reviewerUser, uploaderUser] = await Promise.all([
    db.user.upsert({
      where: { email: "admin@fifer.gov" },
      update: {},
      create: {
        email: "admin@fifer.gov",
        name: "Admin User",
        passwordHash: await bcrypt.hash("Admin123!", 12),
        role: "ADMIN",
      },
    }),
    db.user.upsert({
      where: { email: "reviewer@fifer.gov" },
      update: {},
      create: {
        email: "reviewer@fifer.gov",
        name: "Sarah Reviewer",
        passwordHash: await bcrypt.hash("Review123!", 12),
        role: "REVIEWER",
      },
    }),
    db.user.upsert({
      where: { email: "uploader@fifer.gov" },
      update: {},
      create: {
        email: "uploader@fifer.gov",
        name: "John Uploader",
        passwordHash: await bcrypt.hash("Upload123!", 12),
        role: "UPLOADER",
      },
    }),
  ]);

  console.log("✓ Users created");

  // ── Systems ─────────────────────────────────────────────────────────────────
  const [gssSystem, devSystem] = await Promise.all([
    db.system.upsert({
      where: { name: "GSS Production" },
      update: {},
      create: {
        name: "GSS Production",
        description: "General Support System — Production environment. FIPS 199 Moderate baseline.",
      },
    }),
    db.system.upsert({
      where: { name: "DEV Environment" },
      update: {},
      create: {
        name: "DEV Environment",
        description: "Development and testing environment. Low baseline.",
      },
    }),
  ]);

  console.log("✓ Systems created");

  // ── Evidence items ──────────────────────────────────────────────────────────
  const seedEvidence = [
    {
      filename: "access-control-policy-v3.pdf",
      mimeType: "application/pdf",
      sizeBytes: 245760,
      status: "TAGGED" as EvidenceStatus,
      systemId: gssSystem.id,
      uploadedById: uploaderUser.id,
      tags: [
        { family: "AC" as NistFamily, controlIds: ["AC-1", "AC-2", "AC-3", "AC-6"], confidence: 0.97, status: "ACCEPTED" as TagStatus, rationale: "Document is an access control policy directly mapping to AC family requirements including account management, access enforcement, and least privilege." },
        { family: "IA" as NistFamily, controlIds: ["IA-2", "IA-5"], confidence: 0.78, status: "AI_SUGGESTED" as TagStatus, rationale: "Policy includes sections on identification and authentication requirements including MFA and password management." },
      ],
    },
    {
      filename: "siem-audit-log-export-2024-q4.csv",
      mimeType: "text/csv",
      sizeBytes: 1048576,
      status: "TAGGED" as EvidenceStatus,
      systemId: gssSystem.id,
      uploadedById: uploaderUser.id,
      tags: [
        { family: "AU" as NistFamily, controlIds: ["AU-2", "AU-3", "AU-6", "AU-9"], confidence: 0.99, status: "ACCEPTED" as TagStatus, rationale: "CSV export from SIEM containing audit log records with timestamps, user IDs, event types, and outcome — directly evidences AU-2 through AU-9 controls." },
        { family: "SI" as NistFamily, controlIds: ["SI-4"], confidence: 0.65, status: "REJECTED" as TagStatus, rationale: "Audit logs tangentially support SI-4 monitoring but primary mapping is to AU family." },
      ],
    },
    {
      filename: "vulnerability-scan-tenable-nov2024.pdf",
      mimeType: "application/pdf",
      sizeBytes: 3145728,
      status: "TAGGED" as EvidenceStatus,
      systemId: gssSystem.id,
      uploadedById: reviewerUser.id,
      tags: [
        { family: "RA" as NistFamily, controlIds: ["RA-5", "RA-7"], confidence: 0.95, status: "ACCEPTED" as TagStatus, rationale: "Tenable vulnerability scan report directly evidences RA-5 (Vulnerability Monitoring and Scanning) and RA-7 (Risk Response)." },
        { family: "SI" as NistFamily, controlIds: ["SI-2", "SI-3"], confidence: 0.88, status: "ACCEPTED" as TagStatus, rationale: "Scan identifies unpatched software vulnerabilities supporting SI-2 (Flaw Remediation) documentation." },
        { family: "CA" as NistFamily, controlIds: ["CA-7"], confidence: 0.72, status: "AI_SUGGESTED" as TagStatus, rationale: "Vulnerability scan is part of continuous monitoring program supporting CA-7." },
      ],
    },
    {
      filename: "mfa-enrollment-screenshot-2024.png",
      mimeType: "image/png",
      sizeBytes: 512000,
      status: "TAGGED" as EvidenceStatus,
      systemId: gssSystem.id,
      uploadedById: uploaderUser.id,
      tags: [
        { family: "IA" as NistFamily, controlIds: ["IA-2", "IA-2(1)"], confidence: 0.94, status: "ACCEPTED" as TagStatus, rationale: "Screenshot of MFA enrollment dashboard showing multi-factor authentication enabled for all privileged users, directly evidencing IA-2(1)." },
      ],
    },
    {
      filename: "backup-recovery-test-report-oct2024.pdf",
      mimeType: "application/pdf",
      sizeBytes: 892928,
      status: "PENDING" as EvidenceStatus,
      systemId: gssSystem.id,
      uploadedById: uploaderUser.id,
      tags: [],
    },
    {
      filename: "network-diagram-v2.png",
      mimeType: "image/png",
      sizeBytes: 1572864,
      status: "PROCESSING" as EvidenceStatus,
      systemId: devSystem.id,
      uploadedById: reviewerUser.id,
      tags: [],
    },
    {
      filename: "configuration-baseline-rhel9.csv",
      mimeType: "text/csv",
      sizeBytes: 65536,
      status: "TAGGED" as EvidenceStatus,
      systemId: devSystem.id,
      uploadedById: uploaderUser.id,
      tags: [
        { family: "CM" as NistFamily, controlIds: ["CM-2", "CM-6", "CM-7"], confidence: 0.96, status: "AI_SUGGESTED" as TagStatus, rationale: "RHEL9 configuration baseline CSV evidences CM-2 (Baseline Configuration), CM-6 (Configuration Settings), and CM-7 (Least Functionality)." },
      ],
    },
  ];

  for (const ev of seedEvidence) {
    const existing = await db.evidence.findFirst({
      where: { filename: ev.filename, systemId: ev.systemId },
    });
    if (existing) continue;

    const { tags, ...evidenceData } = ev;
    const created = await db.evidence.create({
      data: {
        ...evidenceData,
        storagePath: `seed-${Date.now()}-${ev.filename}`,
        uploadedAt: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000),
      },
    });

    if (tags.length > 0) {
      await db.evidenceTag.createMany({
        data: tags.map((t) => ({
          ...t,
          evidenceId: created.id,
          reviewedAt: t.status !== "AI_SUGGESTED" ? new Date() : null,
        })),
      });
    }

    await db.auditEntry.create({
      data: {
        action: "EVIDENCE_UPLOADED" as AuditAction,
        evidenceId: created.id,
        userId: ev.uploadedById,
        meta: { filename: ev.filename, sizeBytes: ev.sizeBytes },
      },
    });
  }

  console.log("✓ Evidence and tags created");

  // ── Audit entries ───────────────────────────────────────────────────────────
  // Tag review audit entries
  const taggedEvidence = await db.evidence.findMany({
    where: { status: "TAGGED" },
    include: { tags: { where: { status: { not: "AI_SUGGESTED" } } } },
    take: 5,
  });

  for (const ev of taggedEvidence) {
    for (const tag of ev.tags) {
      const action: AuditAction = tag.status === "ACCEPTED" ? "TAG_ACCEPTED" : "TAG_REJECTED";
      const existing = await db.auditEntry.findFirst({
        where: { evidenceId: ev.id, action },
      });
      if (!existing) {
        await db.auditEntry.create({
          data: {
            action,
            evidenceId: ev.id,
            userId: reviewerUser.id,
            meta: { tagId: tag.id, family: tag.family },
          },
        });
      }
    }
  }

  console.log("✓ Audit entries created");
  console.log("\n✅ Seed complete!");
  console.log("\nTest credentials:");
  console.log("  admin@fifer.gov     / Admin123!    (ADMIN)");
  console.log("  reviewer@fifer.gov  / Review123!   (REVIEWER)");
  console.log("  uploader@fifer.gov  / Upload123!   (UPLOADER)");
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect());
