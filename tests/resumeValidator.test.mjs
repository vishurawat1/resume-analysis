import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeGarbledCharacterRatio,
  normalizeResumeTextForValidation,
  validateResumeText,
} from "../src/lib/resumeValidator.ts";

const SAMPLE_VALID_RESUME = `
Jordan Patel
San Francisco, CA | jordan.patel@example.com | +1 (415) 555-0192 | https://github.com/jordanpatel

Summary
Full-stack software engineer with 4 years of experience building high-throughput TypeScript and PostgreSQL services.

Experience
Software Engineer II, CloudMetrics Inc. (2023 - Present)
- Built distributed ingestion pipelines processing 1.2M daily events with TypeScript, Node.js, and Kafka.
- Reduced p95 API latency from 420ms to 145ms by refactoring SQL query plans and adding Redis read-through caching.
- Led automated schema validation across 12 microservices, cutting production parser incidents by 60%.

Software Engineer, FinLedger Corp. (2021 - 2023)
- Implemented Next.js customer onboarding workflows and Stripe webhook reconciliation endpoints.

Projects
OpenTelemetry Diff Inspector
- Built an open-source CLI tool comparing structured JSON telemetry snapshots in CI pipelines.

Skills
TypeScript, JavaScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker, AWS

Education
B.S. in Computer Science, University of California, Davis (2021)
`;

describe("resumeValidator", () => {
  it("accepts a well-structured resume with core sections and contact info", () => {
    const result = validateResumeText(SAMPLE_VALID_RESUME);

    assert.equal(result.isValid, true);
    assert.equal(result.status, "valid");
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
    assert.ok(result.wordCount >= 80);
    assert.equal(result.contactSignals.hasEmail, true);
    assert.equal(result.contactSignals.hasPhone, true);
    assert.equal(result.contactSignals.hasProfileLink, true);
    assert.ok(result.detectedSections.includes("experience"));
    assert.ok(result.detectedSections.includes("skills"));
    assert.ok(result.detectedSections.includes("education"));
    assert.ok(result.detectedSections.includes("projects"));
    assert.deepEqual(result.missingSections, []);
  });

  it("rejects empty or whitespace-only extracted text", () => {
    const result = validateResumeText("   \n\r\n   ");

    assert.equal(result.isValid, false);
    assert.equal(result.status, "invalid");
    assert.equal(result.characterCount, 0);
    assert.equal(result.wordCount, 0);
    assert.ok(result.errors[0].includes("No readable text"));
  });

  it("rejects too-short text from scanned or incomplete documents", () => {
    const result = validateResumeText("John Doe Resume 2025");

    assert.equal(result.isValid, false);
    assert.equal(result.status, "invalid");
    assert.ok(result.wordCount < 15);
    assert.ok(result.errors.some((e) => e.includes("too short")));
  });

  it("rejects heavily corrupted or replacement-character text", () => {
    const corrupted = Array.from({ length: 40 }, () => "\uFFFD\uFFFD\u0007\u25A1").join(" ");
    const ratio = computeGarbledCharacterRatio(corrupted);
    const result = validateResumeText(corrupted);

    assert.ok(ratio > 0.35);
    assert.equal(result.isValid, false);
    assert.equal(result.status, "invalid");
    assert.ok(result.errors.some((e) => e.includes("corrupted")));
  });

  it("returns warning status when readable resume misses contact details or core headers", () => {
    const sparseText = `
      Built multiple backend services in Python and Go during the last three years while leading sprint planning,
      monitoring reliability, automating deployment pipelines, debugging production database slowdowns,
      writing integration tests, coordinating product releases, and mentoring junior engineers across teams.
    `;
    const result = validateResumeText(sparseText);

    assert.equal(result.isValid, true);
    assert.equal(result.status, "warning");
    assert.equal(result.contactSignals.hasEmail, false);
    assert.equal(result.contactSignals.hasPhone, false);
    assert.ok(result.missingSections.includes("experience"));
    assert.ok(result.missingSections.includes("education"));
    assert.ok(result.missingSections.includes("skills"));
    assert.ok(result.warnings.length >= 2);
  });

  it("normalizes line breaks and respects custom threshold options", () => {
    const normalized = normalizeResumeTextForValidation("Line 1\r\n\r\n\r\nLine 2\u00a0end  ");
    assert.equal(normalized, "Line 1\n\nLine 2 end");

    const shortButAllowed = validateResumeText("Senior engineer building APIs and distributed services across multiple cloud regions.", {
      minWords: 5,
      minChars: 20,
      recommendedMinWords: 5,
    });
    assert.equal(shortButAllowed.isValid, true);
  });

  it("handles Unicode bullets, dashes, and NFC/NFD accented characters without inflating garbledRatio", () => {
    const unicodeResume = `
José García
Zürich, Switzerland — jose.garcia@example.com — +41 44 555 0142

Summary
Développeur full-stack designing resilient résumé parsing services — fluent in English, Français, and Español.

Experience
Senior Engineer, Helvetia Cloud AG (2022 – Present)
• Built ETL pipelines processing Jose\u0301 and Garci\u0301a customer records with NFC/NFD normalization and zero data loss.
• Reduced API latency by 40% across São Paulo and Montréal edge nodes – verified with automated benchmarks.
• Authored developer documentation and re\u0301sume\u0301 quality checks for €120k+ annual infrastructure savings.

Skills
TypeScript, Node.js, PostgreSQL, Docker, Kubernetes, GraphQL, Terraform, OpenTelemetry

Education
M.Sc. in Computer Science, ETH Zürich (2020)
`;

    const result = validateResumeText(unicodeResume);

    assert.equal(result.garbledRatio, 0);
    assert.equal(result.isValid, true);
    assert.equal(result.status, "valid");
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
  });

  it("rejects all-symbol noise and enforces the maxGarbledRatio boundary", () => {
    const allSymbolNoise = Array.from({ length: 20 }, () => "□◆◇▲▼★☆■●○").join(" ");
    const noiseResult = validateResumeText(allSymbolNoise);

    assert.equal(noiseResult.garbledRatio, 1);
    assert.equal(noiseResult.isValid, false);
    assert.equal(noiseResult.status, "invalid");
    assert.ok(noiseResult.errors.some((e) => e.includes("corrupted")));

    // 100 non-whitespace characters across 20 space-separated tokens:
    // exactly 35% suspicious characters passes (<= maxGarbledRatio), 36% fails (> maxGarbledRatio).
    const buildBoundaryInput = (suspiciousCount) => {
      const chars = "a".repeat(100 - suspiciousCount) + "□".repeat(suspiciousCount);
      return chars.match(/.{5}/g).join(" ");
    };

    const atBoundary = validateResumeText(buildBoundaryInput(35));
    assert.equal(atBoundary.garbledRatio, 0.35);
    assert.equal(atBoundary.isValid, true);

    const overBoundary = validateResumeText(buildBoundaryInput(36));
    assert.equal(overBoundary.garbledRatio, 0.36);
    assert.equal(overBoundary.isValid, false);
    assert.equal(overBoundary.status, "invalid");
    assert.ok(overBoundary.errors.some((e) => e.includes("corrupted")));
  });

  it("handles non-string runtime inputs gracefully without throwing", () => {
    const result = validateResumeText(null);

    assert.equal(result.isValid, false);
    assert.equal(result.status, "invalid");
    assert.equal(result.characterCount, 0);
    assert.equal(result.wordCount, 0);
    assert.equal(result.garbledRatio, 1);
  });
});
