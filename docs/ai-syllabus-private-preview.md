# Study Campus — private AI syllabus preview

Status: staged code only. **No production migration, new Edge Function deployment, billing activation, or student access.** Existing local file reader remains free and works without AI.

## How to try after branch review

- In the existing demo environment, append `aiPreview=1` to the URL and read a sample file/paste text. The review dialog shows the recorded fictional extraction. It sends nothing, does not alter the current syllabus, and does not save to a calendar. Demo can be used without a Gemini key.
- Only the opt-in preview route shows the internal recorded example or internal synthetic live test. The recorded example never invokes Gemini. The synthetic developer-only mode accepts only the bundled fictional input.
- Real syllabus text now requires `AI_SYLLABUS_MODE=subscription`, an explicit `AI_SYLLABUS_SUBSCRIPTION_REVIEWED=yes` deployment attestation, a non-revoked paid billing-period entitlement, and the database's independent enable flag. The old `paid_private` mode is disabled; it cannot grant real-text access. The subscription SQL is still a review draft and no lifecycle writer is installed. There is no public launch or live checkout.
- Do not use free Gemini to launch an API client available to EEA, UK or Swiss students. Google also prohibits API clients directed to or likely accessed by under-18s. Confirm paid project, regional and age eligibility, privacy disclosures, authorization and eligibility before enabling the campus. Only user-approved, editable extracted text (not the PDF/Word file) goes to Gemini. Results are drafts; students must check dates, topics and weights before saving. Save privately first; sharing and adding dates are separate actions.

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

## Paid-only monthly subscriptions (updated product decision)

No free AI plan, trial, starter credits, variable usage invoices, or overage charges. Regular non-AI Study Campus remains free. Renewals are recurring monthly payments until canceled; unused included credits reset after each successfully paid new billing period. Recommend cancellation effective at period end and no mid-cycle plan changes until a reviewed upgrade flow exists. The student sees the monthly renewal price, plan allowance, action credit cost, remaining balance and reset date.

| Plan | Monthly subscription price | Included credits | Estimated Gemini cost if all used on bounded syllabus extraction |
|---|---:|---:|---:|
| Starter | €5 | 100 | $0.465 |
| Plus | €10 | 250 | $1.1625 |

One credit per successfully generated and settled bounded syllabus draft (not raw Google tokens). Provider/validation failure releases the reserved subscription credit; it still consumes a technical attempt. A crash or uncertain settlement holds the reservation until reconciliation, rather than silently granting extra credits. The reservation alone is not proof of delivery. Additional AI features must have independently measured costs and a reviewed credit weight before activation. Up to 20 technical attempts per user per UTC day; 10-second cooldown; platform maximum 500/day, 10,000/calendar month, independently configurable downwards, disabled by default. At the pinned token budget, 10,000 paid attempts imply approximately $46.50/month in Gemini usage, excluding preview tests, price changes, other projects and costs. Do not promise this as a provider invoice ceiling. Admission/capacity management is needed before selling subscriptions so paid entitlements can be used despite the platform safety cap. No automatic fallback or retries.

This is inference cost only, not profit. Stripe payment and Billing fees, currency conversion, taxes, hosting, support, failed requests, refunds and chargebacks must be accounted for. Stripe UK's listed EEA card rate is 2.5% + £0.20, with another 2% if conversion applies; exact fees depend on account and payment method. Confirm account-specific Billing and payment fees, registrations and tax-inclusive pricing before selling.

### Staged implementation and launch blockers

- `docs/ai-subscription-proposed.sql`: private invoice-keyed paid periods and reservation ledger. No default credit or entitlement, no client access to billing data or quota mutation, no provider service permission to create paid periods/increase budget. Internal DB flag defaults off. One active non-revoked paid period only; overlap fails closed. Atomic reservation, one-time settlement, expiry, renewal, daily and global budget checks. No live migration or Stripe writes from this file.
- Existing gateway now accepts `subscription` for real text only. It rejects unpaid or expired access before either Gemini call. It does not trust a client redirect or payment claim. The checkout plans in the private preview are read-only until payment integration is tested; no fake purchase button or balance. Existing normal reader unaffected.
- Stripe-hosted Checkout and Customer Portal selected and sandbox products created. See [sandbox billing implementation](ai-billing-sandbox.md) for staged test-only integration and remaining production blockers (no live account changes). Separate AI catalog and revenue; never use tutor Connect destination charges. Before enabling checkout: create and verify separate recurring prices/products in sandbox, confirm tax requirements, associate a unique Stripe customer to each authenticated student, durably record checkout attempt and reuse idempotency key, prevent duplicate subscriptions, retrieve and validate Stripe session/invoice/price ownership and amount, reconcile verified signed webhook events on invoice.paid, payment failure, subscription lifecycle, dispute/refund/early fraud, and validate fresh state against out-of-order events. Reconciler must lock reservations before grant/revocation and never duplicate an invoice. Test current period grant, payment failure, renewal, cancellation, refunds/disputes, duplicates and delivery before production. Manage cancellation in Customer Portal. Only then approve SQL migration, production credentials and explicit switch-on after tax/Google terms review. Keep Stripe secrets in Supabase Edge secrets, not frontend or repo.

Sources (accessed Dec 31, 2026): https://ai.google.dev/gemini-api/docs/pricing ; https://ai.google.dev/gemini-api/terms ; https://supabase.com/docs/guides/functions/auth-headers ; https://stripe.com/gb/pricing .

## Verification

Gateway unit tests cover default disabled, legacy paid-private mode rejected, reviewed subscription mode, unpaid status and extract denial, user authentication, entitlement, origin, private synthetic isolation, reservation-before-provider, settlement on success, credit release on failure, consent, request length, preflight/output caps, no retry and cost formula. Isolated SQL tests cover real role/privilege behavior, paid-only access, expiry, revocation, credits and global budget under concurrent requests. Browser tests cover the paywall with simulated status; they do not prove a real Stripe purchase. Browser tests are supplied for desktop and phone with a simulated endpoint. The actual Gemini connection and one fictional fixture were verified in the prior isolated live experiment, not the new gateway. Run full repository CI and the SQL integration tests before activation.
