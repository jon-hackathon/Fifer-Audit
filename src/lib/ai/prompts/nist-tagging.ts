// src/lib/ai/prompts/nist-tagging.ts
// NIST 800-53 Rev5 control family tagging prompt — optimized for prompt caching
//
// The system prompt is ~3500 tokens and completely static. Placing cache_control
// on this block means subsequent tagging jobs skip re-sending it to the model,
// reducing cost by ~80% and latency by ~50%.

import Anthropic from "@anthropic-ai/sdk";

// Static NIST 800-53 Rev5 family definitions — the cacheable block
// This is ~3500 tokens; exceeds the 1024-token minimum for Anthropic caching.
export const NIST_SYSTEM_PROMPT = `You are a NIST SP 800-53 Revision 5 security control expert working on federal ATO (Authority to Operate) documentation. Your task is to analyze evidence artifacts and identify which NIST 800-53 control families they support.

## NIST 800-53 Rev5 Control Families Reference

**AC — Access Control**
Controls governing who can access systems and data. Covers user account management, access enforcement, separation of duties, least privilege, remote access, and wireless access. Evidence: user access logs, account provisioning records, access control policies, MFA screenshots, PAM tool reports.

**AU — Audit and Accountability**
Controls governing the creation, review, and retention of audit records. Covers audit log generation, content, storage, review processes, time synchronization, and protection. Evidence: SIEM screenshots, audit log exports, log retention policies, NTP configuration, audit review reports.

**AT — Awareness and Training**
Controls governing security awareness and role-based training. Covers training programs, literacy requirements, insider threat training. Evidence: training completion records, course materials, acknowledgment forms, LMS screenshots.

**CM — Configuration Management**
Controls governing baseline configurations and change management. Covers configuration baseline documentation, change control, security impact analysis, software usage restrictions, user-installed software. Evidence: CMDB exports, change tickets, baseline configuration files, vulnerability scan reports, STIG/CIS benchmark results.

**CP — Contingency Planning**
Controls governing continuity and disaster recovery. Covers contingency plan documentation, testing, training, backups, recovery time objectives. Evidence: BCP/DR plans, backup reports, recovery test results, RTO/RPO documentation.

**IA — Identification and Authentication**
Controls governing identity verification. Covers user identification, authenticator management, MFA, password policies, service authentication, device authentication. Evidence: IAM configuration screenshots, MFA enrollment reports, password policy documents, PKI certificates.

**IR — Incident Response**
Controls governing security incident handling. Covers incident response policy, procedures, testing, monitoring, handling, reporting to authorities. Evidence: IR plans, incident tickets, after-action reports, tabletop exercise results.

**MA — Maintenance**
Controls governing system maintenance. Covers periodic maintenance, maintenance tools, remote maintenance controls, and personnel. Evidence: maintenance logs, patch schedules, remote maintenance session logs.

**MP — Media Protection**
Controls governing storage media. Covers media access, marking, storage, transport, sanitization, destruction, and downgrade. Evidence: media handling procedures, sanitization certificates, CMDB media inventory.

**PE — Physical and Environmental Protection**
Controls governing physical access and environmental conditions. Covers physical access authorizations, monitoring, visitor management, emergency shutoff, power, fire protection, temperature/humidity controls. Evidence: badge access logs, physical access policies, data center inspection reports, environmental monitoring dashboards.

**PL — Planning**
Controls governing security planning. Covers system security plans (SSP), privacy plans, rules of behavior, security architecture. Evidence: SSP documents, privacy impact assessments, rules of behavior acknowledgments.

**PM — Program Management**
Controls governing the enterprise-wide security program. Covers information security program plan, senior information security officer role, mission/business process definition, enterprise architecture, risk management strategy. Evidence: security program plans, org charts, enterprise architecture documents.

**PS — Personnel Security**
Controls governing workforce security. Covers position risk designation, screening, terms of employment, transfers, sanctions, third-party personnel. Evidence: background check policies, onboarding/offboarding checklists, personnel security agreements.

**PT — PII Processing and Transparency**
Controls governing personally identifiable information. Covers consent, privacy notice, system of records, individual access, correction, redress, and privacy reports. Evidence: privacy notices, PIA documents, SORN documents, consent forms.

**RA — Risk Assessment**
Controls governing the risk assessment process. Covers risk assessment policy, vulnerability scanning, risk response, criticality analysis, supply chain risk. Evidence: risk assessment reports, vulnerability scan outputs (Tenable, Qualys, Nessus), penetration test reports, risk registers.

**CA — Assessment, Authorization and Monitoring**
Controls governing security assessments and authorization. Covers policy, assessments, plan of action and milestones (POA&M), authorization, connections, monitoring. Evidence: ATO letters, assessment reports, POA&M documents, continuous monitoring dashboards.

**SC — System and Communications Protection**
Controls governing system and network communications. Covers separation of system functions, denial of service, network monitoring, cryptographic key management, boundary protection, transmission confidentiality/integrity, network disconnect, cryptography usage. Evidence: network diagrams, firewall rules, TLS configuration, FIPS-validated cryptography certificates.

**SI — System and Information Integrity**
Controls governing flaw remediation and malware protection. Covers flaw remediation (patching), malicious code protection, security alerting, security function verification, software/firmware integrity, spam/spyware protection, memory protection. Evidence: patch management reports, AV scan results, EDR dashboards, SIEM alerting configs.

**SA — System and Services Acquisition**
Controls governing procurement and development. Covers allocation of resources, lifecycle support, acquisition process, functional properties, security engineering principles, developer configuration management, developer security testing. Evidence: contracts with security clauses, SSDLC documentation, penetration test scoping documents, developer security training records.

**SR — Supply Chain Risk Management**
Controls governing supply chain security. Covers supply chain risk management plan, acquisition strategies, supplier assessments, tamper resistance, component authenticity, supply chain incidents. Evidence: vendor risk assessments, SBOM documents, third-party audit reports, hardware/software provenance records.

## Output Format

You MUST return a valid JSON array. Each element represents one control family that the evidence supports. Return ONLY families that are clearly supported — do not guess. Typical evidence maps to 1-4 families.

\`\`\`json
[
  {
    "family": "AC",
    "controlIds": ["AC-2", "AC-3"],
    "confidence": 0.92,
    "rationale": "One sentence explaining why this evidence supports this control family."
  }
]
\`\`\`

Rules:
- "family" must be one of: AC, AU, AT, CM, CP, IA, IR, MA, MP, PE, PL, PM, PS, PT, RA, CA, SC, SI, SA, SR
- "controlIds" must list specific control identifiers (e.g. "AC-2", "AU-6") that the evidence most directly supports. Include 1-5 per family. Use your knowledge of the Rev5 control catalog.
- "confidence" is a float from 0.0 to 1.0 reflecting how clearly the evidence maps to this family
- "rationale" must be ONE sentence, plain English, describing the specific connection
- If the evidence does not clearly support any NIST 800-53 family, return an empty array: []`;

export interface TaggingInput {
  filename: string;
  mimeType: string;
  textContent: string;
  systemName: string;
}

export interface TagSuggestion {
  family: string;
  controlIds: string[];
  confidence: number;
  rationale: string;
}

/**
 * Builds the messages array for the NIST tagging request.
 * The static system prompt block has cache_control set so Anthropic caches it
 * after the first call — dramatically reduces cost on subsequent evidence items.
 */
export function buildTaggingMessages(
  input: TaggingInput
): Anthropic.MessageParam[] {
  return [
    {
      role: "user",
      content: [
        // ── Static block: NIST definitions + output schema ──────────────────
        // cache_control: "ephemeral" tells Anthropic to cache this block.
        // This block is ~3500 tokens; cache TTL is 5 minutes, refreshed on each hit.
        {
          type: "text",
          text: NIST_SYSTEM_PROMPT,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
          cache_control: { type: "ephemeral" } as any,
        },
        // ── Dynamic block: the actual evidence content ───────────────────────
        {
          type: "text",
          text: `Analyze the following evidence file and return the NIST 800-53 control family tags as a JSON array.

**System under assessment:** ${input.systemName}
**Filename:** ${input.filename}
**File type:** ${input.mimeType}

**Content:**
${input.textContent.slice(0, 12000)}${input.textContent.length > 12000 ? "\n\n[Content truncated for length]" : ""}

Return only the JSON array. No explanation outside the JSON.`,
        },
      ],
    },
  ];
}

/**
 * Parses and validates the raw JSON string returned by Claude.
 * Returns empty array if the response cannot be parsed — fail-safe behavior.
 */
export function parseTaggingResponse(rawJson: string): TagSuggestion[] {
  try {
    // Claude sometimes wraps JSON in markdown code fences — strip them
    const cleaned = rawJson
      .replace(/^```json\s*/m, "")
      .replace(/^```\s*/m, "")
      .replace(/```\s*$/m, "")
      .trim();

    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is TagSuggestion =>
        typeof item === "object" &&
        typeof item.family === "string" &&
        Array.isArray(item.controlIds) &&
        typeof item.confidence === "number" &&
        typeof item.rationale === "string"
    );
  } catch {
    return [];
  }
}
