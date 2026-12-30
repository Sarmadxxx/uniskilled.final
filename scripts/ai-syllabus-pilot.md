# Study Campus: private Gemini syllabus evaluation

This change is a developer-only first step. It does not connect Gemini to the website, deploy anything, change the database, or require billing. No student accounts, files, prompts or real syllabuses are accepted. Do not copy this CLI into the browser.

## Run the offline check

From the repository root with Node 22 or newer:

```sh
node --test tests/site/ai-syllabus-pilot.test.mjs
node scripts/ai-syllabus-pilot.mjs
```

The offline command compares the existing fixed-rule parser with hand-labelled fictional English, Arabic and ambiguous syllabuses. It makes zero API calls. The automated tests mock Google's network responses; they are not evidence of live model accuracy.

## First live developer test (only after the owner creates an unbilled test project)

1. In Google AI Studio (https://aistudio.google.com/apikey), create a dedicated API key, confirm its project is on the free tier and billing is disabled. Never paste the key in chat, frontend code, repository secrets used by a public build, or a terminal command saved to shell history.
2. In a private Bash terminal, use `read -rs -p 'Gemini API key: ' GEMINI_API_KEY; export GEMINI_API_KEY; echo` to enter the key without echoing it. Run `GEMINI_FREE_TEST_CONFIRMED=yes node scripts/ai-syllabus-pilot.mjs --live english`, then `unset GEMINI_API_KEY`. For the other two examples, replace `english` with `arabic` or `ambiguous`. Each invocation makes at most one token-count request and one generation request; no retry or fallback model. The environment confirmation is an operator attestation, not automatic billing verification.
3. Review the extracted fields and four comparison checks. An incorrect result sets exit code 2; no result is persisted. The paid-rate estimate uses reported input, output and thinking tokens, not an actual charge. Compare quality and actual quota usage before progressing.

Gemini 3.5 Flash-Lite: 3,000 preflight input tokens, 1,500 requested maximum output tokens, minimal thinking, no tools/grounding, 20-second timeout per request. There is no global monthly budget enforcement here because this is an isolated CLI; a future deployed gateway must implement persistent atomic per-user and global usage limits before calls.

## Existing UI and eventual integration

The existing syllabus importer (`studyhq-syllabus.js`, `studyhq-syllabus-logic.js`) looks up the university/course library and otherwise parses PDF, DOCX and text on-device. It already has a review dialog, private save, optional sharing, and explicit add-to-deadlines action. Keep those intact. The planned integration is a small opt-in **Improve with AI** action in that review dialog when the local parser fails or the student requests it. It must show consent before transmitting text, preview differences, retain the original local result on errors, and require confirmation before saving or adding dates. No automatic AI reprocessing on login and no automatic sharing.

Do not ship the free-tier API to public users in the EEA, UK or Switzerland: Google's additional terms require paid services for API clients available in those regions. They also restrict apps likely to be accessed by under-18 users. Before public activation, confirm eligibility, data processing, privacy notices, lawful handling and age restrictions; enforce authentication, ownership, a server-only key, abuse controls and a persistent budget. Pricing is a later decision, not part of this test. The pilot sends only the bundled fictional text to Gemini.

References, checked 2026-12-30:
- https://ai.google.dev/gemini-api/terms
- https://ai.google.dev/gemini-api/docs/pricing
- https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite
- https://aistudio.google.com/api-reference/tokens/count-tokens
- https://aistudio.google.com/api-reference/generate-content
