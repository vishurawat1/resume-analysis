# AI Resume Analyzer

A full-stack resume analysis application built with Next.js and TypeScript. It evaluates resumes, compares them with target job descriptions, generates actionable improvement suggestions, and exports structured ATS-oriented PDFs.

## Features

- Parse PDF and DOCX resumes.
- Generate resume feedback and job-description alignment analysis.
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

1. The application prepares a structured analysis request from the resume and optional job description.
2. A SHA-256 prompt hash is used to check the Firestore cache.
3. On a cache miss, the server calls the configured AI provider.
4. The response is validated and normalized into the application's expected structure.
5. The UI displays analysis results and editable improvement suggestions.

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
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run test:waterfall` | Run the AI provider waterfall test |

## Project status

This repository is an actively developed project. Verify provider configuration, Firebase rules, and deployment settings before using it with real personal documents or production users.

## Links

- [GitHub repository](https://github.com/vishurawat1/resume-analysis)
- [Portfolio](https://rawwat.com)
