# AI Resume Analyzer

A full-stack resume analysis application built with Next.js and TypeScript. It evaluates resumes, compares them with target job descriptions, generates actionable improvement suggestions, and exports structured ATS-oriented PDFs.

## Features

- Parse PDF and DOCX resumes with deterministic pre-analysis text quality validation (`src/lib/resumeValidator.ts`).
- Generate resume feedback and job-description alignment analysis with strict payload normalization (`src/lib/analysisNormalizer.ts`).
- Present strengths, weaknesses, keyword coverage, and score breakdowns.
- Review and apply AI-generated bullet-point improvements.
- Export a structured, text-selectable PDF resume.
- Cache repeat AI requests using Firestore-backed prompt hashes.
- Authenticate users with Firebase Authentication.

## Technology

| Area | Stack |
| --- | --- |
| Application | Next.js App Router, React, TypeScript |
| UI | Tailwind CSS, Framer Motion, Lucide |
| Charts | Recharts |
| Authentication and data | Firebase Authentication, Firestore |
| AI providers | Groq, Gemini, OpenAI-compatible endpoints |
| Document parsing | pdf-parse, mammoth |
| PDF generation | @react-pdf/renderer |

## AI request flow

1. `/api/parse` extracts text from PDF or DOCX uploads and runs deterministic validation (`validateResumeText`), returning HTTP `422` (`UNREADABLE_RESUME`) for empty, scanned-only, or corrupted files.
2. `/api/analyze` re-validates `resumeText` before spending AI quota (`422` on invalid input), then prepares a structured analysis request from the resume and optional job description.
3. A SHA-256 prompt hash is used to check the Firestore cache.
4. On a cache miss, the server calls the configured AI provider waterfall.
5. `normalizeAnalysisResult` rejects non-object AI responses (`502 INVALID_AI_PAYLOAD`), clamps numeric scores, and sanitizes suggestions and intelligence sections.
6. The UI displays analysis results, validation diagnostics, and editable improvement suggestions.

Provider availability and response quality depend on the configured API and its current limits.

## Security model

- Keep AI provider secrets and service-account credentials on the server.
- Do not expose private keys through `NEXT_PUBLIC_*` variables.
- Configure Firestore security rules before using real user data.
- Keep local environment files out of Git.
- Apply suitable rate limits at the deployment or API gateway layer; in-memory limits do not provide shared enforcement across multiple server instances.

## Run locally

### Requirements
- Node.js compatible with the installed Next.js version
- npm
- Firebase project
- At least one supported AI provider API key

### Install

```bash
git clone https://github.com/vishurawat1/resume-analysis.git
cd resume-analysis
npm install
```

### Configure environment

Copy the example file:

```bash
cp .env.example .env.local
```

Fill in the required values for your Firebase project and at least one AI provider. Optional integrations can remain unset if you are not using those features.

**Never commit `.env.local` or real provider credentials.** The committed `.env.example` should contain variable names and safe placeholders only.

### Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests for resume validation and analysis normalization |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run test:waterfall` | Run the AI provider waterfall test |

## Project status

This repository is an actively developed project. Verify provider configuration, Firebase rules, and deployment settings before using it with real personal documents or production users.

## Links

- [GitHub repository](https://github.com/vishurawat1/resume-analysis)
- [Portfolio](https://rawwat.com)
