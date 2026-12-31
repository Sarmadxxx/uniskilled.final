# Study Campus — private AI syllabus preview

Status: staged code only. **No production migration, new Edge Function deployment, billing activation, or student access.** Existing local file reader remains free and works without AI.

## How to try after branch review

- In the existing demo environment, append `aiPreview=1` to the URL and read a sample file/paste text. The review dialog shows the recorded fictional extraction. It sends nothing, does not alter the current syllabus, and does not save to a calendar. Demo can be used without a Gemini key.
- The private live action is invisible unless the URL has the preview flag **and** the authenticated user is authorized in the server-only allowlist. The flag is not an entitlement. The backend is disabled unless `AI_SYLLABUS_MODE` is set and quota infrastructure is available.
- `synthetic`: only the bundled fictional syllabus reaches Gemini. No arbitrary text will be accepted. Developer testers only; no real student data.
- `paid_private`: requires BOTH paid/private compliance approval by operator (`AI_SYLLABUS_PAID_PRIVATE_REVIEWED=yes`) and a time-limited reviewed tester allowlist in the DB. This is not a payment system or automatic entitlement. Confirm paid project, Google regional and age restrictions, privacy disclosures, authorizations and eligibility **before** enabling it. An operator flag is an attestation, not automatic proof of compliance or billing. Only user-approved, editable extracted text (not the PDF/Word file) goes to Gemini. Results are drafts; students must check dates, topics and weights before saving. Save privately first; sharing and adding dates are separate actions.
- Do not use free Gemini to launch an API client available to EEA, UK or Swiss students. Google also prohibits API clients directed to or likely accessed by under-18s. Do not activate for the campus until those terms are addressed. No billing is activated by this code.

## Proposed limits (server enforced once quota SQL is installed)

| Scope | Rule |
|---|---|
| Model | Gemini 3.5 Flash-Lite, standard text only |
| Character limit | 12,000 characters, 52,000-byte request body |
| Tokens | preflight input 3,000; requested output including thinking 1,500 |
| User | 3 attempts per UTC day, 20 per UTC calendar month; 10-second cooldown |
| Whole platform | 10 attempts per UTC day, 100 per UTC calendar month |
| Retry | none; reservations count even if countTokens, validation, timeout or provider fails; duplicate request IDs rejected |
| Other tools | no search grounding, files, tools, fallback model or context caching |

`docs/ai-syllabus-quota-proposed.sql` is a **review-only SQL draft**, deliberately outside the migrations folder. Before activation, use the Supabase CLI to generate the migration, test real Postgres limits/role grants (including concurrent requests across users, duplicate IDs, UTC cutovers and revocation), check advisors and get an explicit deployment approval. The function refuses to generate if auth, entitlement or durable reservation fails. The schema contains no source text or model output, only time-limited access and reservation metadata. SQL is not executed in this branch and no DB concurrency claim is made. Apply retention review before release.

## Cost (USD; Gemini API only)

Google standard text pricing verified 2026-12-31: $0.30 per million input tokens; $2.50 per million output tokens including thinking. The successfully verified fictional sample was 310 input + 256 output + 0 thinking = $0.000733 hypothetical paid equivalent. The planned preflight/output caps imply $0.00465 per full-size attempt (100 × $0.00465 = $0.465/month; 20 × = $0.093 per enrolled tester). The caps are not a guarantee of Google's invoice: actual usage/prices may differ, failed requests may incur usage, and other features/projects are excluded. Review provider quotas and actual billing reports before scaling. Google free-tier capacity is separate from application limits. No paid services enabled by this change.

| Attempts | Sample-size estimate | At planned token limits |
|---:|---:|---:|
| 100 | $0.0733 | $0.465 |
| 1,000 | $0.733 | $4.65 |
| 10,000 | $7.33 | $46.50 |

## Payment recommendation (not implemented)

Keep existing free parser. Do not charge for a development preview. When the AI Study Pass includes genuinely useful quiz/flashcard/semester features, test **€2.99/month** with a bounded allowance; price and credits must be confirmed after usage/market validation. Do not advertise unlimited AI or sell access to incomplete features. Use existing Stripe Checkout with Apple Pay where supported; unlock entitlements only from verified successful server-side payment events, not client-side claims or checkout redirects. No Stripe changes in this branch. Provide cancellation and transparent renewal/expiry, applicable taxes, and local payment terms. Replace the developer allowlist with a separately reviewed entitlement ledger at that stage.

Sources (accessed Dec 31, 2026): https://ai.google.dev/gemini-api/docs/pricing ; https://ai.google.dev/gemini-api/terms ; https://supabase.com/docs/guides/functions/auth-headers .

## Verification

Gateway unit tests cover default disabled, reviewed paid mode, user authentication, entitlement, origin, private synthetic isolation, reservation-before-provider, consent, request length, preflight/output caps, provider failure, no retry and cost formula. Browser tests are supplied for desktop and phone with a simulated endpoint. The actual Gemini connection and one fictional fixture were verified in the prior isolated live experiment, not the new gateway. Run full repository CI and the SQL integration tests before activation.
