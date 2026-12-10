# PrepPath — government exam preparation portal

A free-first, local-first preparation app. Students can register, upload a permitted PDF, extract selectable-text MCQs, manually correct and verify answers, generate a private test, take it with autosaved responses, and review a deterministic result. No paid API or external authentication provider is required.

> **Architecture note:** This repository was supplied as a Next.js App Router + Drizzle/PostgreSQL starter. It uses React, TypeScript, Tailwind, Next.js route handlers and Drizzle rather than the requested Vite/Express/Prisma stack. The product works as a modular monolith in the supplied runtime. `src/lib` holds auth, parsing and scoring logic; `src/app/api/portal/route.ts` contains HTTP handlers; `src/db` holds the schema.

## Local setup

Prerequisites: Node.js 22+, npm, PostgreSQL 16+ (or Docker Compose). Optional for scanned PDFs: `pdftoppm` from Poppler and Tesseract with `eng` and `hin` language data. OCR runs locally only when these executables are installed. No credit card is needed.

1. `docker compose up -d db` (or start an equivalent local PostgreSQL database).
2. `cp .env.example .env` and set a **new** `AUTH_SECRET` (`openssl rand -hex 32`). Set `DATABASE_URL` if needed.
3. `npm install`
4. `npx drizzle-kit migrate` on a fresh database, or `npx drizzle-kit push` during local iterative development.
5. `psql "$DATABASE_URL" -f scripts/seed.sql`. Optional: `node scripts/seed-demo.mjs` to insert one clearly labeled fictional sample exam (not an official past paper).
6. `npm run dev` and open `http://localhost:3000`.
7. Register a student account. To assign the **first** administrator in local development, run `psql "$DATABASE_URL" -c "UPDATE users SET role='admin' WHERE email='your-email@example.com';"`. An admin can then assign manager/admin roles in the UI.

Run unit tests: `node --experimental-strip-types --test tests/*.test.mjs` (includes parser, pattern and analysis tests; `tests/ailet-pattern.test.mjs` is an integration test that needs the seed) (the integration test is skipped without a URL). With the app running and the database migrated, run the full suite: `INTEGRATION_BASE_URL=http://localhost:3000 node --experimental-strip-types --test tests/*.test.mjs`. Integration tests create disposable sample accounts/documents in your development database. Run production validation: `npx next typegen && npm exec tsc -- --noEmit && npm run build`.

## Core workflow

1. Create an account, open **PDF to exam**, confirm permission to upload, and choose a PDF (15 MB and 50 pages maximum).
2. Open the document and select **Extract questions**. Digitally generated PDFs use local `pdfjs-dist`. Textless PDFs attempt local Poppler/Tesseract OCR. If OCR tools are absent, the job fails with an actionable message; install them and retry. Processing jobs and errors are database-backed. Processing currently runs in the request, so use small documents and a host with adequate request timeouts.
3. Compare extracted questions against the original PDF using **View original PDF**. Manually add any missed MCQs. Enter an answer key as `1. B` on separate lines, or upload a text/PDF key. Matching marks entries **needs review**, never verified.
4. For each question, edit its text/options/details, click an option letter to designate an answer, and explicitly **Approve**. Only approved questions with verified answers are eligible.
5. Choose an **Exam pattern** (for example *AILET UG*) to build a real-format mock, or *Custom* to set your own duration, then generate the exam (see *Exam patterns* below). Reprocessing a source linked to a generated exam is disabled, and linked questions cannot be edited, to preserve score reproducibility.
6. Start the exam, navigate questions, and select answers. Each response is saved to PostgreSQL. The server enforces the deadline; expired attempts are finalized on the next read or by the open client. Submitting twice returns the same stored result.
7. Review score, applicable maximum, accuracy, excluded questions, question outcomes, explanations, bookmarks and issue reports.

Published exams are visible to everyone; only a manager who owns an exam or an admin may publish one. Private student exams remain visible only to their owner. Admins can assign roles, inspect jobs and reports, add exam categories, and publish reviewed exams. Managers can create text notes.

## Exam patterns (real-format mocks)

A pattern stores an exam's real structure: its sections in order, questions per section, marks, negative marks and timer. `scripts/seed.sql` ships **AILET UG (BA LLB)**: English Language 50, Current Affairs & GK 30, Logical Reasoning 70; +1 / −0.25 / 0 unanswered; 120 minutes. Run `npx drizzle-kit migrate` (adds `exam_patterns`, `exams.pattern_id`, `exam_questions.section`) and re-run the seed to get it.

- **Section placement:** a question's *subject* is matched to a section name or alias first ("English", "GK", "Reasoning"...). If the subject is left as *General*, the question number decides, using each section's printed range (AILET: Q1–50, Q51–80, Q81–150). Questions that fit neither are listed in the generate panel and left out.
- **Short PDFs** produce a shorter test: same marking and section order, timer scaled to the share of questions present (minimum 5 minutes). Extra questions beyond a section's count are not used.
- Marks and negative marks always come from the pattern, not from each question. The test shows section tabs, and results include a section-wise score.
- Admins can add more patterns with `POST patterns` (see API docs). Category is set from the pattern.

## Passages (reading comprehension and other passage sets)

Extraction now detects passages: a "Directions (Q. 1–6): Read the passage…" line (the range is used when present), "Passage I"-style headings, and long unlabelled text blocks between questions. A section heading ends a passage. In review, the **Passages** panel shows each passage with the question numbers it covers, and you can edit the text, change the range, remove a passage or add a missing one. When an exam is generated, a passage set stays whole (it is never split to fill a section), and during the test the passage is shown beside its questions. Passages and their questions are locked once used in an exam.

## Results: right/wrong, explanations, topic gaps, feedback

After submission the result page shows feedback on scoring, negative marking, strongest and weakest section, topic gaps, passage-question accuracy and time use; a section-wise table; a topic table (Gap / Practise / Strong, click to filter); and every question marked right, wrong or skipped, with your option, the correct option and its explanation (passage available inline).

- **Explanations** come from (1) a solutions key uploaded in "Match an answer key" (lines like `12. (c) Explanation: …`, continuation lines included), (2) the question editor, or (3) optionally a free local model: set `OLLAMA_MODEL` (and `OLLAMA_URL` if not the default) in `.env`, then use **Draft missing explanations** in review. The model is given the verified answer and the result is labelled "AI draft". Explanations and topics can still be edited after a question is used in an exam; nothing else can.
- **Topics** are taken from the question's topic field, otherwise suggested from keywords for the question's section (synonyms, reading comprehension, polity, blood relations, legal reasoning, and so on), and saved when the exam is generated.

## Data and security

- `drizzle/0000_rainy_richard_fisk.sql` is the initial migration; `scripts/seed.sql` inserts exam category names only, **not purported official papers**.
- Passwords are bcrypt-hashed. Sessions are HMAC-signed HTTP-only, SameSite=Lax cookies with seven-day expiry. Write requests check Origin. The secret must be set for production.
- Documents live in `.data/uploads` outside the public directory. Downloads check ownership; keep `.data` private, backed up and on persistent storage. Do not deploy to ephemeral storage without replacing this storage layer.
- PDF uploads require a PDF signature, enforce size/page limits and detect duplicates per owner. Treat uploaded PDFs as untrusted. A robust malware scan/content-disarm pipeline is **not implemented**.
- Answer keys are not returned in public exam/catalog/attempt-before-submission endpoints. Unverified questions are excluded by the scorer. A correct MCQ earns its configured marks; an incorrect answer loses its configured negative marks; unanswered earns zero. Multiple answers use exact-set matching. Numerical answers use fixed absolute tolerance `0.0001` (not yet configurable). Negative totals are permitted.
- Back up both PostgreSQL and `.data/uploads` together. For deletion/retention requests, an operator must currently delete data manually; self-service account deletion is not implemented. Avoid logging private responses or document contents.

## Honest limitations / remaining work

**Implemented:** local registration/login/logout, roles, profile and target exam, public landing page and exam catalog, categories, private PDF upload, text extraction, optional local OCR invocation, deterministic basic MCQ parser, persistent job status, answer-key normalization/matching with manual verification, question editor, private exam generation, authorized publication, timed attempt/autosave/resume via dashboard, transactional idempotent scoring, results/review, text notes, bookmarks, reports, dashboard and admin summary, initial migration and scoring tests.

**Partial:** OCR requires separately installed binaries and may fail on Hindi/multi-column/math/table/diagram-heavy PDFs; reading order and layout are heuristic. Answer keys match by question number only; repeated numbers across sections/set codes can be ambiguous. Repeated answer numbers in a key overwrite earlier entries. There is no answer-key provenance table or confidence-based semantic matching. Processing jobs persist, but there is no external worker or automatic background retry. Processing inside a request may time out on serverless hosts. Practice mode currently uses the same post-submit answer visibility as timed mode. Analytics shows real attempt history and score summaries but not subject/topic charts. Notes are text-only, with no PDF notes upload. The landing page lists example exam categories; it does not claim official past papers exist.

**Not implemented:** password reset without a configured email provider, application-level rate limiting, public document distribution and copyright takedown workflow, account self-deletion, PDF page crops/image editor, multi-correct authoring UI, passage/figure support, exam sections/set-specific mapping, configurable numerical tolerance, background workers, full topic analytics, entitlement/payment system, extensive integration/E2E tests, PDF malware scanning and formal exam supervision. Do not use the app to host high-stakes official tests without addressing these gaps.

## Deploying to Vercel + Neon

The hosted setup stores PDFs in a **private Vercel Blob store** (browsers upload straight to Blob, so Vercel's 4.5 MB request limit doesn't apply), uses **Neon Postgres** through its pooled connection string, and runs PDF extraction in the API function (up to 300 s). Locally nothing changes: without `BLOB_READ_WRITE_TOKEN` PDFs still go to `.data/uploads`.

1. **Code on GitHub.** Keep the repository private. Never commit `.env`, `.data/`, database dumps or `.backup-*` folders (all in `.gitignore`).
2. **Create the Vercel project:** Vercel → Add New → Project → import the GitHub repository (framework: Next.js, default build settings). Check Settings → Functions that Fluid compute is on.
3. **Database:** in the project, Storage → create a Neon Postgres database (or create one at neon.com). Make sure `DATABASE_URL` is the **pooled** URL (hostname contains `-pooler`) with `sslmode=require`.
4. **File storage:** Storage → Create → Blob → access **Private** → connect it to the project. This adds `BLOB_READ_WRITE_TOKEN`.
5. **Environment:** add `AUTH_SECRET` (`openssl rand -hex 32`) for Production and Preview. Then redeploy.
6. **Set up the database once** from your machine: `DATABASE_URL="<Neon pooled URL>" node scripts/db-setup.mjs`. This applies all migrations and seeds categories and exam patterns, and is safe to re-run.
7. **First admin:** register on the deployed site, then run `DATABASE_URL="<Neon pooled URL>" node scripts/db-setup.mjs --admin=you@example.com`.

Limits on the hosted site: scanned PDFs (no selectable text) can't be OCR'd, because the Tesseract binaries aren't available; the local Ollama explainer isn't reachable either. Vercel's Hobby plan is for personal, non-commercial use, Neon's free plan has 1 GB of storage and pauses when idle (the first request after a pause is slower), and the app has no rate limiting or malware scanning yet. Back up Neon and the Blob store together.

See [API documentation](docs/API.md) for route details.
