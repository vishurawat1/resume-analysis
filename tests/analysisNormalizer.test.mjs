import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  InvalidAnalysisPayloadError,
  normalizeAnalysisResult,
} from "../src/lib/analysisNormalizer.ts";

describe("analysisNormalizer", () => {
  it("normalizes a valid full AI analysis payload cleanly", () => {
    const raw = {
      overallScore: 84.4,
      roleFitAnalysis: "  Strong alignment with backend platform requirements.  ",
      sectionScores: {
        Experience: 88,
        Skills: 82,
        Education: 90,
        Projects: 79,
        Formatting: 91,
        KeywordOptimization: 76,
      },
      weaknesses: ["  Add latency metrics  ", ""],
      strengths: ["Distributed systems experience"],
      suggestions: [
        {
          original: "  Worked on APIs ",
          improved: " Reduced API p95 latency by 35%  ",
          reason: " Adds measurable impact ",
          impact: "Critical",
        },
      ],
      keywordAnalysis: {
        missing: [" Kubernetes ", "   "],
        density: 72.6,
      },
      improvementImpact: 18,
      locationIntelligence: {
        candidateLocation: "Bengaluru, India",
        jobLocation: "Bengaluru, India",
        workModel: "Hybrid",
        commuteFeasibility: "Easy",
        distanceEstimate: "12 km",
        verdict: "Strong local match.",
        relocationAdvice: "No relocation required.",
      },
      companyIntelligence: {
        name: "Acme Cloud",
        legitimacyStatus: "Verified Enterprise",
        legitimacyScore: 93,
        industry: "Cloud Infrastructure",
        estimatedTier: "Public Tech",
        overview: "Well-established cloud provider.",
        greenFlags: ["Clear compensation band"],
        redFlags: ["Tight on-call rotation"],
        verdict: "Safe and reputable employer.",
      },
      seniorityFit: {
        candidateLevel: "Senior Engineer",
        jobLevel: "Senior Engineer",
        fitVerdict: "Exact Match",
        estimatedSalaryRange: "$140k - $170k",
      },
    };

    const result = normalizeAnalysisResult(raw);

    assert.equal(result.overallScore, 84);
    assert.equal(result.roleFitAnalysis, "Strong alignment with backend platform requirements.");
    assert.deepEqual(result.sectionScores, {
      Experience: 88,
      Skills: 82,
      Education: 90,
      Projects: 79,
      Formatting: 91,
      KeywordOptimization: 76,
    });
    assert.deepEqual(result.weaknesses, ["Add latency metrics"]);
    assert.deepEqual(result.strengths, ["Distributed systems experience"]);
    assert.deepEqual(result.suggestions, [
      {
        original: "Worked on APIs",
        improved: "Reduced API p95 latency by 35%",
        reason: "Adds measurable impact",
        impact: "Critical",
      },
    ]);
    assert.deepEqual(result.keywordAnalysis, { missing: ["Kubernetes"], density: 73 });
    assert.equal(result.improvementImpact, 18);
    assert.equal(result.companyIntelligence.name, "Acme Cloud");
    assert.equal(result.companyIntelligence.legitimacyScore, 93);
    assert.deepEqual(result.companyIntelligence.redFlags, ["Tight on-call rotation"]);
    assert.equal(result.seniorityFit.fitVerdict, "Exact Match");
  });

  it("rejects null, primitives, and array AI payloads", () => {
    const invalidPayloads = [null, undefined, "oops", 42, true, [], [{ overallScore: 80 }]];

    for (const payload of invalidPayloads) {
      assert.throws(
        () => normalizeAnalysisResult(payload),
        InvalidAnalysisPayloadError,
        `Expected payload ${JSON.stringify(payload)} to be rejected`
      );
    }
  });

  it("clamps scores strictly and preserves explicit zero values", () => {
    const result = normalizeAnalysisResult({
      overallScore: 0,
      sectionScores: {
        Experience: -25,
        Skills: 145,
        Education: "not-a-number",
        Projects: 0,
        Formatting: Infinity,
        KeywordOptimization: 99.6,
      },
      keywordAnalysis: {
        density: 0,
      },
      improvementImpact: 1,
      companyIntelligence: {
        legitimacyScore: 150,
      },
    });

    assert.equal(result.overallScore, 0);
    assert.deepEqual(result.sectionScores, {
      Experience: 0,
      Skills: 100,
      Education: 5,
      Projects: 0,
      Formatting: 85,
      KeywordOptimization: 100,
    });
    assert.equal(result.keywordAnalysis.density, 0);
    assert.equal(result.improvementImpact, 5);
    assert.equal(result.companyIntelligence.legitimacyScore, 100);

    const upper = normalizeAnalysisResult({
      overallScore: 120,
      improvementImpact: 99,
      keywordAnalysis: { density: 180 },
      companyIntelligence: { legitimacyScore: 0 },
    });

    assert.equal(upper.overallScore, 100);
    assert.equal(upper.improvementImpact, 25);
    assert.equal(upper.keywordAnalysis.density, 100);
    assert.equal(upper.companyIntelligence.legitimacyScore, 0);
  });

  it("filters malformed suggestions and normalizes invalid impact levels to High", () => {
    const result = normalizeAnalysisResult({
      overallScore: 75,
      suggestions: [
        null,
        "bad-entry",
        [],
        { original: "missing improved" },
        { improved: "missing original" },
        { original: "   ", improved: "Valid improved" },
        { original: "Led team", improved: "Led team of 6 engineers", impact: "Extreme" },
        { original: "Built UI", improved: "Built accessible React UI", reason: "", impact: "Medium" },
        { original: "Cut costs", improved: "Cut cloud spend by 22%", reason: "Strong ROI", impact: "Critical" },
      ],
    });

    assert.deepEqual(result.suggestions, [
      {
        original: "Led team",
        improved: "Led team of 6 engineers",
        reason: "Optimized for quantifiable impact and ATS alignment",
        impact: "High",
      },
      {
        original: "Built UI",
        improved: "Built accessible React UI",
        reason: "Optimized for quantifiable impact and ATS alignment",
        impact: "Medium",
      },
      {
        original: "Cut costs",
        improved: "Cut cloud spend by 22%",
        reason: "Strong ROI",
        impact: "Critical",
      },
    ]);
  });

  it("sanitizes non-string array entries and applies defaults on empty objects", () => {
    const result = normalizeAnalysisResult({
      weaknesses: [null, 123, "  ", {}],
      strengths: "invalid",
      keywordAnalysis: { missing: [null, "TypeScript", 42, "  "] },
      companyIntelligence: { greenFlags: [], redFlags: "not-an-array" },
    });

    assert.equal(result.overallScore, 70);
    assert.equal(result.weaknesses.length, 2);
    assert.equal(result.strengths.length, 2);
    assert.deepEqual(result.keywordAnalysis.missing, ["TypeScript"]);
    assert.equal(result.keywordAnalysis.density, 60);
    assert.equal(result.improvementImpact, 15);
    assert.equal(result.companyIntelligence.greenFlags.length, 2);
    assert.deepEqual(result.companyIntelligence.redFlags, []);
  });

  it("preserves candidateLocation override precedence and applies location/company fallbacks", () => {
    const overridden = normalizeAnalysisResult(
      {
        overallScore: 78,
        locationIntelligence: {
          candidateLocation: "Mumbai, India",
        },
      },
      {
        candidateLocation: "  Pune, India  ",
        location: "Remote",
        company: "Example Labs",
      }
    );

    assert.equal(overridden.locationIntelligence.candidateLocation, "Pune, India");
    assert.equal(overridden.locationIntelligence.jobLocation, "Remote");
    assert.equal(overridden.companyIntelligence.name, "Example Labs");

    const fromRaw = normalizeAnalysisResult(
      {
        locationIntelligence: {
          candidateLocation: "Austin, TX",
          jobLocation: "New York, NY",
        },
        companyIntelligence: {
          name: "Raw Corp",
        },
      },
      {
        candidateLocation: "   ",
        location: "Fallback City",
        company: "Fallback Corp",
      }
    );

    assert.equal(fromRaw.locationIntelligence.candidateLocation, "Austin, TX");
    assert.equal(fromRaw.locationIntelligence.jobLocation, "New York, NY");
    assert.equal(fromRaw.companyIntelligence.name, "Raw Corp");

    const defaults = normalizeAnalysisResult({});
    assert.equal(defaults.locationIntelligence.candidateLocation, "Not specified on resume");
    assert.equal(defaults.locationIntelligence.jobLocation, "As specified in job posting");
    assert.equal(defaults.companyIntelligence.name, "Target Organization");
  });

  it("falls back safely on Infinity, -Infinity, NaN, booleans, empty or whitespace strings, and non-numeric values", () => {
    const edgeValues = [
      Infinity,
      -Infinity,
      NaN,
      "Infinity",
      "-Infinity",
      "NaN",
      true,
      false,
      "",
      "   ",
      "\t\n",
      [],
      [42],
      {},
      Symbol("score"),
    ];

    for (const value of edgeValues) {
      const result = normalizeAnalysisResult({
        overallScore: value,
        sectionScores: {
          Experience: value,
          Skills: value,
          Education: value,
          Projects: value,
          Formatting: value,
          KeywordOptimization: value,
        },
        keywordAnalysis: { density: value },
        improvementImpact: value,
        companyIntelligence: { legitimacyScore: value },
      });

      const label = typeof value === "symbol" ? value.toString() : String(value);

      assert.equal(result.overallScore, 70, `overallScore fallback failed for ${label}`);
      assert.deepEqual(
        result.sectionScores,
        {
          Experience: 70,
          Skills: 70,
          Education: 75,
          Projects: 70,
          Formatting: 85,
          KeywordOptimization: 60,
        },
        `sectionScores fallback failed for ${label}`
      );
      assert.equal(result.keywordAnalysis.density, 60, `density fallback failed for ${label}`);
      assert.equal(result.improvementImpact, 15, `improvementImpact fallback failed for ${label}`);
      assert.equal(
        result.companyIntelligence.legitimacyScore,
        85,
        `legitimacyScore fallback failed for ${label}`
      );

      for (const score of [
        result.overallScore,
        ...Object.values(result.sectionScores),
        result.keywordAnalysis.density,
        result.improvementImpact,
        result.companyIntelligence.legitimacyScore,
      ]) {
        assert.equal(Number.isFinite(score), true, `non-finite score leaked for ${label}`);
      }
    }
  });

  it("parses finite numeric strings and normalizes negative zero cleanly", () => {
    const result = normalizeAnalysisResult({
      overallScore: -0,
      sectionScores: {
        Experience: " 88.6 ",
        Skills: "105",
        Education: "-12",
        Projects: "0",
      },
      keywordAnalysis: { density: " 74.2 " },
      improvementImpact: "2",
      companyIntelligence: { legitimacyScore: "91.5" },
    });

    assert.equal(Object.is(result.overallScore, 0), true);
    assert.equal(result.sectionScores.Experience, 89);
    assert.equal(result.sectionScores.Skills, 100);
    assert.equal(result.sectionScores.Education, 0);
    assert.equal(result.sectionScores.Projects, 0);
    assert.equal(result.keywordAnalysis.density, 74);
    assert.equal(result.improvementImpact, 5);
    assert.equal(result.companyIntelligence.legitimacyScore, 92);
  });
});
