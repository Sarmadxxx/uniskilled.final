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

## Proposed prepaid Study Campus AI credits (not implemented)

No subscription for the first commercial pilot. The local parser remains free. Show two optional, one-time packs: **€5 for 100 credits** and **€10 for 250 credits**. These are proposed launch prices, not active Stripe products. Credits are app usage units, not cash withdrawals or raw Google tokens. The user sees the action price before confirming, remaining credits afterwards, and can top up via Stripe Checkout (Apple Pay where available) when they run out. No automatic top-ups or recurring charge. Review applicable expiration, refund, tax, consumer and regional rules before selling.

Start with one credit for one bounded syllabus extraction. Add quiz/calendar/flashcard credit prices only after measuring their actual token costs. Backend meters actual input and output/thinking tokens separately because Google charges different rates, not a single per-token price. The platform pays Google; students purchase a predictable entitlement, not an unrestricted API key. The 3/day and 20/month caps in this document are **private test limits**, not commercial pack entitlements. Don't sell either pack until a separate reviewed commercial quota/credit ledger supports redemption.

| Proposed pack | Bounded syllabus attempts if all spent on syllabus | Estimated Gemini input/output cost at planned cap (USD) |
|---|---:|---:|
| €5 / 100 credits | 100 | $0.465 |
| €10 / 250 credits | 250 | $1.1625 |

This is provider inference cost only, not profit. Stripe fees, exchange rates, taxes, hosting, support, failed requests, refunds and chargebacks must be accounted for. Stripe UK's listed EEA card rate is 2.5% + £0.20, with another 2% if conversion applies; exact fees depend on account and payment method. Do not promise unlimited AI or a firm margin from one synthetic fixture.

Implementation requirements for the next stage:
- Stripe Checkout one-time purchase, with trusted server-side product/price mapping. AI top-ups are platform revenue; do not route them through tutor destination-charge or payout flows.
- Grant credits exactly once only after server-side verified successful payment events. Keep an auditable append-only purchase/usage/refund ledger; duplicate webhooks are idempotent. No access granted on the client or a checkout redirect.
- Atomically reserve the displayed number of credits and platform budget before generation, reject insufficient balance, settle only on successful delivery, release the user-credit reservation on provider/validation failure (the internal attempt still counts against the technical safety budget). No retries without user action. Handle refund/chargeback reconciliation; never grant a negative or inconsistent usable balance.
- Separate technical global/day/user limits from purchased credits to prevent abuse or uncontrolled provider spend. Set commercial limits after private SQL security/concurrency validation and fee/cost review. Explicitly approve paid provider eligibility/billing and product terms before launch.
- No Stripe changes, billing activation, balance grants or commercial access in this branch.

Sources (accessed Dec 31, 2026): https://ai.google.dev/gemini-api/docs/pricing ; https://ai.google.dev/gemini-api/terms ; https://supabase.com/docs/guides/functions/auth-headers ; https://stripe.com/gb/pricing .

## Verification

Gateway unit tests cover default disabled, reviewed paid mode, user authentication, entitlement, origin, private synthetic isolation, reservation-before-provider, consent, request length, preflight/output caps, provider failure, no retry and cost formula. Browser tests are supplied for desktop and phone with a simulated endpoint. The actual Gemini connection and one fictional fixture were verified in the prior isolated live experiment, not the new gateway. Run full repository CI and the SQL integration tests before activation.
