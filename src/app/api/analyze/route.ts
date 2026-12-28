import { NextRequest, NextResponse } from "next/server";
import {
  InvalidAnalysisPayloadError,
  normalizeAnalysisResult,
} from "@/lib/analysisNormalizer";
import { getResumeAnalysisPrompt } from "@/lib/prompts";
import { validateResumeText } from "@/lib/resumeValidator";
import { authorizeMeteredRequest, buildQuotaHeaders } from "@/lib/usageMeter";
import { generateAIResponseWithMeta } from "@/services/aiService";

export async function POST(req: NextRequest) {
  try {
    const authGate = await authorizeMeteredRequest(req, { bucket: "analyze", cost: 1, rateLimit: 30 });
    if (!authGate.ok) return authGate.response;

    const { resumeText, jobDescription, company, location, jobTitle, candidateLocation } = await req.json();

    if (!resumeText || !jobDescription) {
      return NextResponse.json(
        { error: "Missing resumeText or jobDescription" },
        { status: 400 }
      );
    }

    if (typeof resumeText !== "string" || typeof jobDescription !== "string") {
      return NextResponse.json({ error: "Invalid payload format" }, { status: 400 });
    }

    if (resumeText.length > 25000 || jobDescription.length > 15000) {
      return NextResponse.json({ error: "Payload exceeds maximum allowed length" }, { status: 400 });
    }

    const validation = validateResumeText(resumeText);
    if (!validation.isValid) {
      return NextResponse.json(
        {
          error: validation.errors[0] || "Resume text could not be validated for analysis.",
          code: "UNREADABLE_RESUME",
          validation,
        },
        { status: 422 }
      );
    }

    const resolvedCompany = typeof company === "string" ? company.trim() : undefined;
    const resolvedLocation = typeof location === "string" ? location.trim() : undefined;
    const resolvedJobTitle = typeof jobTitle === "string" ? jobTitle.trim() : undefined;
    const resolvedCandidateLocation =
      typeof candidateLocation === "string" ? candidateLocation.trim() : undefined;

    const prompt = getResumeAnalysisPrompt(resumeText, jobDescription, {
      company: resolvedCompany,
      location: resolvedLocation,
      jobTitle: resolvedJobTitle,
      candidateLocation: resolvedCandidateLocation,
    });
    const aiMeta = await generateAIResponseWithMeta(prompt);
    const text = aiMeta.text;

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      console.error("Failed to parse AI JSON response:", text);
      return NextResponse.json(
        { error: "AI returned invalid JSON format. Please try again." },
        { status: 502 }
      );
    }

    let sanitizedResult;
    try {
      sanitizedResult = normalizeAnalysisResult(parsed, {
        company: resolvedCompany,
        location: resolvedLocation,
        candidateLocation: resolvedCandidateLocation,
      });
    } catch (err) {
      if (err instanceof InvalidAnalysisPayloadError) {
        console.error("Malformed AI analysis payload:", err.message);
        return NextResponse.json(
          {
            error: "AI returned a malformed analysis payload. Please try again.",
            code: "INVALID_AI_PAYLOAD",
          },
          { status: 502 }
        );
      }
      throw err;
    }

    const nextQuota = await authGate.consume(aiMeta.cached ? 0 : 1);
    return NextResponse.json(
      { ...sanitizedResult, resumeValidation: validation },
      {
        headers: buildQuotaHeaders(nextQuota),
      }
    );
  } catch (error: unknown) {
    console.error("Error in AI analysis:", error);
    const errorMessage = error instanceof Error ? error.message : "";

    if (errorMessage.includes("429") || errorMessage.includes("quota")) {
      return NextResponse.json(
        { error: "AI rate limit or quota exceeded across all providers. Please try again shortly." },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: "Failed to analyze resume with AI. Please try again." },
      { status: 500 }
    );
  }
}
