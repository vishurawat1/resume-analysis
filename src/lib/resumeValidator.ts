export type ResumeSectionKey =
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "projects";

export type ResumeQualityStatus = "valid" | "warning" | "invalid";

export interface ResumeContactSignals {
  hasEmail: boolean;
  hasPhone: boolean;
  hasProfileLink: boolean;
}

export interface ResumeValidationOptions {
  minWords?: number;
  minChars?: number;
  recommendedMinWords?: number;
  maxGarbledRatio?: number;
}

export interface ResumeValidationResult {
  isValid: boolean;
  status: ResumeQualityStatus;
  characterCount: number;
  wordCount: number;
  lineCount: number;
  garbledRatio: number;
  detectedSections: ResumeSectionKey[];
  missingSections: ResumeSectionKey[];
  contactSignals: ResumeContactSignals;
  errors: string[];
  warnings: string[];
}

export const DEFAULT_MIN_RESUME_WORDS = 15;
export const DEFAULT_MIN_RESUME_CHARS = 80;
export const DEFAULT_RECOMMENDED_MIN_WORDS = 80;
export const DEFAULT_MAX_GARBLED_RATIO = 0.35;

const CORE_SECTIONS: ResumeSectionKey[] = ["experience", "education", "skills"];

const SECTION_PATTERNS: Array<{ key: ResumeSectionKey; pattern: RegExp }> = [
  {
    key: "summary",
    pattern:
      /(?:^|\n)\s*(?:professional\s+summary|executive\s+summary|summary|profile|about\s+me|career\s+objective|objective)\b/i,
  },
  {
    key: "experience",
    pattern:
      /(?:^|\n)\s*(?:work\s+experience|professional\s+experience|employment(?:\s+history)?|experience|internships?|career\s+history)\b/i,
  },
  {
    key: "education",
    pattern:
      /(?:^|\n)\s*(?:education(?:al)?(?:\s+background)?|academic(?:\s+qualifications?)?|qualifications|degrees?)\b/i,
  },
  {
    key: "skills",
    pattern:
      /(?:^|\n)\s*(?:technical\s+skills|core\s+competencies|skills(?:\s*&\s*tools)?|tech\s+stack|technologies|tools\s*&\s*technologies)\b/i,
  },
  {
    key: "projects",
    pattern:
      /(?:^|\n)\s*(?:selected\s+projects|personal\s+projects|key\s+projects|projects|open\s+source)\b/i,
  },
];

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_PATTERN = /(?:\+?\d[\d\s().-]{7,}\d)/;
const PROFILE_LINK_PATTERN =
  /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/|github\.com\/|gitlab\.com\/|portfolio|[a-z0-9-]+\.(?:dev|io|app|me|com)\/)/i;

/**
 * Normalizes line breaks and excess whitespace before structural resume validation.
 */
export function normalizeResumeTextForValidation(rawText: string): string {
  return rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Estimates the proportion of corrupted, replacement, control, or symbol-noise characters
 * relative to total non-whitespace characters.
 */
export function computeGarbledCharacterRatio(text: string): number {
  const nonWhitespace = text.replace(/\s+/g, "");
  if (nonWhitespace.length === 0) return 1;

  let suspiciousChars = 0;
  for (let i = 0; i < nonWhitespace.length; i++) {
    const code = nonWhitespace.charCodeAt(i);
    const ch = nonWhitespace[i];
    const isReplacement = code === 0xfffd;
    const isControl = (code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f);
    const isReadableAscii =
      (code >= 0x20 && code <= 0x7e) && /[a-zA-Z0-9.,;:!?'"()[\]{}/\\&%$#@*+=_-]/.test(ch);
    const isCommonUnicodePunctOrLetter =
      /[\p{L}\p{M}\p{N}•·–—’‘“”₹€£¥°]/u.test(ch);

    if (isReplacement || isControl || (!isReadableAscii && !isCommonUnicodePunctOrLetter)) {
      suspiciousChars += 1;
    }
  }

  return Number((suspiciousChars / nonWhitespace.length).toFixed(4));
}

function detectContactSignals(text: string): ResumeContactSignals {
  return {
    hasEmail: EMAIL_PATTERN.test(text),
    hasPhone: PHONE_PATTERN.test(text),
    hasProfileLink: PROFILE_LINK_PATTERN.test(text),
  };
}

function detectSections(text: string): ResumeSectionKey[] {
  const found: ResumeSectionKey[] = [];
  for (const entry of SECTION_PATTERNS) {
    if (entry.pattern.test(text)) {
      found.push(entry.key);
    }
  }
  return found;
}

/**
 * Runs deterministic, zero-LLM quality and structure diagnostics on extracted resume text.
 * Rejects unreadable, empty, scanned-only, or heavily corrupted inputs before AI spend,
 * while surfacing actionable warnings when core ATS sections or contact signals are absent.
 */
export function validateResumeText(
  rawText: string,
  options: ResumeValidationOptions = {}
): ResumeValidationResult {
  const minWords = options.minWords ?? DEFAULT_MIN_RESUME_WORDS;
  const minChars = options.minChars ?? DEFAULT_MIN_RESUME_CHARS;
  const recommendedMinWords = options.recommendedMinWords ?? DEFAULT_RECOMMENDED_MIN_WORDS;
  const maxGarbledRatio = options.maxGarbledRatio ?? DEFAULT_MAX_GARBLED_RATIO;

  const normalized = typeof rawText === "string" ? normalizeResumeTextForValidation(rawText) : "";
  const characterCount = normalized.length;
  const words = normalized ? normalized.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const lineCount = normalized ? normalized.split("\n").filter((l) => l.trim().length > 0).length : 0;
  const garbledRatio = normalized ? computeGarbledCharacterRatio(normalized) : 1;
  const detectedSections = normalized ? detectSections(normalized) : [];
  const missingSections = CORE_SECTIONS.filter((sec) => !detectedSections.includes(sec));
  const contactSignals = normalized
    ? detectContactSignals(normalized)
    : { hasEmail: false, hasPhone: false, hasProfileLink: false };

  const errors: string[] = [];
  const warnings: string[] = [];

  if (characterCount === 0) {
    errors.push(
      "No readable text could be extracted from the resume. If this is a scanned image PDF, export a text-selectable PDF or DOCX."
    );
  } else {
    if (garbledRatio > maxGarbledRatio) {
      errors.push(
        "The extracted resume text appears corrupted or uses an unsupported font encoding. Please re-export as a standard text PDF or DOCX."
      );
    }

    if (wordCount < minWords || characterCount < minChars) {
      errors.push(
        `Extracted resume text is too short (${wordCount} words, ${characterCount} characters). Ensure the file is not a scanned image or incomplete export.`
      );
    }
  }

  if (errors.length === 0) {
    if (wordCount < recommendedMinWords) {
      warnings.push(
        `Resume content is brief (${wordCount} words). Adding detailed bullet points typically improves analysis accuracy.`
      );
    }

    if (!contactSignals.hasEmail && !contactSignals.hasPhone) {
      warnings.push("No clear email address or phone number was detected in the header.");
    }

    if (missingSections.length > 0) {
      warnings.push(
        `Standard ATS headings not clearly detected: ${missingSections.join(", ")}.`
      );
    }
  }

  const isValid = errors.length === 0;
  const status: ResumeQualityStatus = !isValid
    ? "invalid"
    : warnings.length > 0
    ? "warning"
    : "valid";

  return {
    isValid,
    status,
    characterCount,
    wordCount,
    lineCount,
    garbledRatio,
    detectedSections,
    missingSections,
    contactSignals,
    errors,
    warnings,
  };
}
