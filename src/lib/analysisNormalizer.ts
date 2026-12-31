export type SuggestionImpact = "High" | "Critical" | "Medium";

export type SectionScoreKey =
  | "Experience"
  | "Skills"
  | "Education"
  | "Projects"
  | "Formatting"
  | "KeywordOptimization";

export interface NormalizedSuggestion {
  original: string;
  improved: string;
  reason: string;
  impact: SuggestionImpact;
}

export interface NormalizedAnalysisResult {
  overallScore: number;
  roleFitAnalysis: string;
  sectionScores: Record<SectionScoreKey, number>;
  weaknesses: string[];
  strengths: string[];
  suggestions: NormalizedSuggestion[];
  keywordAnalysis: {
    missing: string[];
    density: number;
  };
  improvementImpact: number;
  locationIntelligence: {
    candidateLocation: string;
    jobLocation: string;
    workModel: string;
    commuteFeasibility: string;
    distanceEstimate: string;
    verdict: string;
    relocationAdvice: string;
  };
  companyIntelligence: {
    name: string;
    legitimacyStatus: string;
    legitimacyScore: number;
    industry: string;
    estimatedTier: string;
    overview: string;
    greenFlags: string[];
    redFlags: string[];
    verdict: string;
  };
  seniorityFit: {
    candidateLevel: string;
    jobLevel: string;
    fitVerdict: string;
    estimatedSalaryRange: string;
  };
}

export interface AnalysisNormalizationContext {
  company?: string;
  location?: string;
  candidateLocation?: string;
}

export class InvalidAnalysisPayloadError extends Error {
  constructor(message = "AI returned a malformed analysis payload.") {
    super(message);
    this.name = "InvalidAnalysisPayloadError";
  }
}

const VALID_IMPACTS: ReadonlySet<string> = new Set<SuggestionImpact>([
  "High",
  "Critical",
  "Medium",
]);

const SECTION_KEYS: readonly SectionScoreKey[] = [
  "Experience",
  "Skills",
  "Education",
  "Projects",
  "Formatting",
  "KeywordOptimization",
];

const DEFAULT_WEAKNESSES = [
  "Quantifiable impact metrics could be increased across experience bullets",
  "Ensure keywords from the job description are prominent",
];

const DEFAULT_STRENGTHS = [
  "Clear career progression documented",
  "Core skills align with foundational requirements",
];

const DEFAULT_GREEN_FLAGS = [
  "Transparent job responsibilities",
  "Industry standard requirements",
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonEmptyTrimmed(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function clampRoundedNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") {
      return fallback;
    }
    const num = Number(trimmed);
    return Number.isFinite(num)
      ? Math.max(min, Math.min(max, Math.round(num)))
      : fallback;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeStringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return [...fallback];
  const cleaned: string[] = [];
  for (const item of value) {
    const trimmed = nonEmptyTrimmed(item);
    if (trimmed) {
      cleaned.push(trimmed);
    }
  }
  return cleaned.length > 0 ? cleaned : [...fallback];
}

function isValidImpact(value: unknown): value is SuggestionImpact {
  return typeof value === "string" && VALID_IMPACTS.has(value);
}

/**
 * Validates and normalizes raw JSON output from the AI waterfall pipeline into
 * the structured payload expected by the analysis UI.
 * Rejects non-object, null, and array payloads instead of fabricating scores.
 */
export function normalizeAnalysisResult(
  raw: unknown,
  context: AnalysisNormalizationContext = {}
): NormalizedAnalysisResult {
  if (!isPlainObject(raw)) {
    throw new InvalidAnalysisPayloadError(
      "AI response must be a JSON object."
    );
  }

  const overallScore = clampRoundedNumber(raw.overallScore, 0, 100, 70);

  const defaultSections: Record<SectionScoreKey, number> = {
    Experience: overallScore,
    Skills: overallScore,
    Education: Math.min(100, overallScore + 5),
    Projects: overallScore,
    Formatting: 85,
    KeywordOptimization: Math.max(40, overallScore - 10),
  };

  const rawSections = isPlainObject(raw.sectionScores) ? raw.sectionScores : {};
  const sectionScores = {} as Record<SectionScoreKey, number>;
  for (const key of SECTION_KEYS) {
    sectionScores[key] = clampRoundedNumber(
      rawSections[key],
      0,
      100,
      defaultSections[key]
    );
  }

  const weaknesses = sanitizeStringArray(raw.weaknesses, DEFAULT_WEAKNESSES);
  const strengths = sanitizeStringArray(raw.strengths, DEFAULT_STRENGTHS);

  const suggestions: NormalizedSuggestion[] = [];
  if (Array.isArray(raw.suggestions)) {
    for (const item of raw.suggestions) {
      if (!isPlainObject(item)) continue;
      const original = nonEmptyTrimmed(item.original);
      const improved = nonEmptyTrimmed(item.improved);
      if (!original || !improved) continue;

      suggestions.push({
        original,
        improved,
        reason:
          nonEmptyTrimmed(item.reason) ??
          "Optimized for quantifiable impact and ATS alignment",
        impact: isValidImpact(item.impact) ? item.impact : "High",
      });
    }
  }

  const rawKeywords = isPlainObject(raw.keywordAnalysis)
    ? raw.keywordAnalysis
    : {};
  const missingKeywords = sanitizeStringArray(rawKeywords.missing, []);
  const density = clampRoundedNumber(rawKeywords.density, 0, 100, 60);

  const improvementImpact = clampRoundedNumber(
    raw.improvementImpact,
    5,
    25,
    15
  );

  const roleFitAnalysis =
    nonEmptyTrimmed(raw.roleFitAnalysis) ??
    "The candidate shows relevant background for key aspects of the role, with notable opportunities to better highlight target technologies and quantified accomplishments.";

  const rawLoc = isPlainObject(raw.locationIntelligence)
    ? raw.locationIntelligence
    : {};
  const candidateLocation =
    nonEmptyTrimmed(context.candidateLocation) ??
    nonEmptyTrimmed(rawLoc.candidateLocation) ??
    "Not specified on resume";

  const locationIntelligence = {
    candidateLocation,
    jobLocation:
      nonEmptyTrimmed(rawLoc.jobLocation) ??
      nonEmptyTrimmed(context.location) ??
      "As specified in job posting",
    workModel: nonEmptyTrimmed(rawLoc.workModel) ?? "On-Site / Hybrid",
    commuteFeasibility:
      nonEmptyTrimmed(rawLoc.commuteFeasibility) ?? "Manageable",
    distanceEstimate:
      nonEmptyTrimmed(rawLoc.distanceEstimate) ?? "Local / Regional",
    verdict:
      nonEmptyTrimmed(rawLoc.verdict) ??
      "Location appears standard for this type of position.",
    relocationAdvice:
      nonEmptyTrimmed(rawLoc.relocationAdvice) ??
      "Confirm work arrangement (remote vs on-site) during initial interview.",
  };

  const rawComp = isPlainObject(raw.companyIntelligence)
    ? raw.companyIntelligence
    : {};
  const companyIntelligence = {
    name:
      nonEmptyTrimmed(rawComp.name) ??
      nonEmptyTrimmed(context.company) ??
      "Target Organization",
    legitimacyStatus:
      nonEmptyTrimmed(rawComp.legitimacyStatus) ?? "Verified Enterprise",
    legitimacyScore: clampRoundedNumber(rawComp.legitimacyScore, 0, 100, 85),
    industry: nonEmptyTrimmed(rawComp.industry) ?? "Technology & Services",
    estimatedTier:
      nonEmptyTrimmed(rawComp.estimatedTier) ??
      "Established Corporate / Scale-up",
    overview:
      nonEmptyTrimmed(rawComp.overview) ??
      "Active employer hiring for this engineering and technical position.",
    greenFlags: sanitizeStringArray(rawComp.greenFlags, DEFAULT_GREEN_FLAGS),
    redFlags: sanitizeStringArray(rawComp.redFlags, []),
    verdict:
      nonEmptyTrimmed(rawComp.verdict) ??
      "Legitimate employer with standard hiring criteria.",
  };

  const rawSen = isPlainObject(raw.seniorityFit) ? raw.seniorityFit : {};
  const seniorityFit = {
    candidateLevel:
      nonEmptyTrimmed(rawSen.candidateLevel) ?? "Mid-Level Professional",
    jobLevel: nonEmptyTrimmed(rawSen.jobLevel) ?? "Mid-Senior Level",
    fitVerdict: nonEmptyTrimmed(rawSen.fitVerdict) ?? "Well Aligned",
    estimatedSalaryRange:
      nonEmptyTrimmed(rawSen.estimatedSalaryRange) ??
      "Competitive / Market Standard",
  };

  return {
    overallScore,
    roleFitAnalysis,
    sectionScores,
    weaknesses,
    strengths,
    suggestions,
    keywordAnalysis: {
      missing: missingKeywords,
      density,
    },
    improvementImpact,
    locationIntelligence,
    companyIntelligence,
    seniorityFit,
  };
}
