# DealGuard — Track 1 Brand Deal Triage Agent

Built for **OVO Hack 48 — Track 1 (Reply in 5 minutes)**. DealGuard triages incoming creator brand pitch emails, extracts grounded commercial terms, audits every deal against OVO Talent's real-world qualification rules, blocks spam/scams before any reply is drafted, and exports a schema-validated `arena/answers.json`.

## Domain Grounding

Based on OVO Talent's **2026 Creator Brand Deal Report** (3,286 brand pitch threads):

- **57% of pitches offer no cash upfront** (gifting or affiliate commission only).
- **25% raise usage rights** (including open-ended, >90-day, or perpetual reuse/ad rights).
- **22% ask for creator rates** without stating a budget (convertible paid leads).
- **Platforms:** TikTok (44%), Instagram (43%), and YouTube (12%), with **TikTok Spark Ads** and **Instagram partnership ads / whitelisting** requiring explicit written durations.

Every `Real Deal` pitch is audited against **Alex Gunnarsson's 3 written questions**:

1. **Cash payment** — Never accept gifting/affiliate pitches blindly; pivot politely to ask about a cash budget (with FTC disclosure reminders).
2. **Usage-rights duration** — Flag open-ended, >90-day, or perpetual usage and require an exact duration in writing.
3. **Covered platforms** — Confirm exact platforms (TikTok, Instagram, YouTube) in writing.

## Architecture: Deterministic Code vs. AI Reasoning

| Stage | Deterministic Engineering (TypeScript) | AI Reasoning (Gemini via server-side `@google/genai`) |
| :--- | :--- | :--- |
| **1. Pre-Processing & Hygiene** | Normalizes text/headers, detects Reply-To domain mismatches, shortened URLs, risky TLDs, credential phishing, advance-fee traps, and prompt-injection text. | Not invoked. |
| **2. Triage Classification** | Enforces strict enum labels (`Real Deal`, `Spam`, `Scam`) and overrides to `Scam` whenever hard Stage 1 triggers fire. | Classifies nuanced outreach and commercial sub-type (`paid_offer`, `rate_inquiry`, `gifting_affiliate`) with grounded rationale. |
| **3. Deal Extraction** | Validates JSON schema; normalizes currency, cash figures, platform names, and numeric usage-day buckets (`<=30`, `31-90`, `>90`, `unspecified`). | Extracts unstructured terms from messy prose without inventing missing figures. |
| **4. Guardrail Engine** | Evaluates Alex's 3 questions, flags open-ended/extended usage, flags brand-safety/FTC-evasion risks, and produces mandatory constraints. | Not invoked for rule evaluation. |
| **5. Reply Drafting & Arena Export** | Enforces Safety Gate (suppresses replies for `Spam` and `Scam`), validates and writes `arena/answers.json` strictly inside `/arena/`. | Drafts concise, manager-ready replies conditioned on extracted terms and Stage 4 mandatory constraints. |

## Project Structure

- `server.ts` — Express server hosting Vite middleware in dev, static `dist/` in prod, and `/api/*` triage & Arena endpoints.
- `src/shared/types.ts` — Strict TypeScript enums and contracts for all 5 stages and `arena/answers.json`.
- `src/shared/starterKit.ts` — 15 fully synthetic brand pitch emails (`.example` domains only; zero real personal data or phone numbers) plus 3 quick demo presets.
- `src/pipeline/ingestAndPrecheck.ts` — Stage 1 deterministic normalization & security hygiene.
- `src/pipeline/schemasAndValidation.ts` — Deterministic normalization, Arena schema validator, and ground-truth evaluation metrics.
- `src/pipeline/guardrailEngine.ts` — Stage 4 deterministic qualification & safety gate engine.
- `src/pipeline/aiReasoning.ts` — Server-only Gemini Interactions API (`gemini-helium`) classification, extraction, and reply drafting.
- `src/pipeline/arenaRunner.ts` — Batch runner writing validated `arena/answers.json` and `arena/traces.json`.
- `src/components/*` — React UI (`Inbox Triage`, `New Pitch`, `Arena Eval`, `Architecture`).

## Setup & Usage

1. Install dependencies: `npm install`
2. Ensure `GEMINI_API_KEY` is configured in the server environment (see `.env.example`; never commit real keys).
3. Start the app: `npm run dev`
4. Open **Inbox Triage** to triage individual pitches, **New Pitch** to test custom synthetic emails, or **Run Batch** / **Arena Eval** to process all 15 starter-kit emails, inspect accuracy metrics, validate schema compliance, and download `arena/answers.json`.

## Synthetic Data & AI Disclosure

- All included emails, creators, brands, and domains (`.example`) are 100% synthetic.
- Classification, structured extraction, and reply drafting use the Gemini API (`@google/genai` Interactions API) exclusively on the server side. Deterministic pre-checks, schema normalization, Alex's 3-question rules, Safety Gate reply suppression, and `arena/answers.json` validation are implemented in plain TypeScript.
