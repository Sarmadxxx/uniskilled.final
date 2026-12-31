# UniSkilled AI — paid subscription test integration

**Sandbox only.** No production SQL migration, live Stripe charge, real AI call, or student entitlement has been enabled. The production Supabase project is explicitly rejected by the payment functions. The existing tutor payment and payout endpoints are unchanged.

## Stripe sandbox catalog (verified 2026-12-31)

| Plan | Monthly fee | Included allowance | Stripe test price |
|---|---:|---:|---|
| Starter | €5 | 100 credits | `price_1UsnreAHKBfu6wG2vAZg3GVm` |
| Plus | €10 | 250 credits | `price_1UsnrnAHKBfu6wG2MEIeni1f` |

Both prices are fixed EUR recurring monthly, with no trial. No automatic overages or rollover. Renewals occur until cancellation. The sandbox Customer Portal configuration `bpc_1Uso1kAHKBfu6wG2ra4RlBhK` allows invoice history, payment method changes and cancellation at period end, but no mid-cycle plan changes. It is the first/default configuration **in the sandbox only**. All AI checkout/portal calls explicitly use the separate sandbox catalog/configuration.

## What was proven and what is not proven

- Stripe-hosted Starter Checkout was exercised with a fictional customer and Stripe test card. The €5/mo price, sandbox banner and eligible Apple Pay button were shown. Stripe independently returned checkout `complete`, `payment_status=paid`, an active subscription, EUR 500-cent paid invoice, succeeded PaymentIntent and captured charge. The test subscription was subsequently canceled immediately to avoid synthetic renewal traffic. No real charge, real customer, or wallet payment was made.
- The Stripe API object shapes were checked against this actual sandbox payment (invoice line period, subscription item period, invoice payment, PaymentIntent and Charge). Unit fixtures use fictional IDs for all customer/payment objects.
- Code is staged. Checkout and webhook functions have **not** been deployed or connected to a Stripe event destination. The sandbox schema is tested in disposable Postgres only. No real webhooks have reached UniSkilled's DB. Renewal, cancellation, failure, stale or duplicate events, and risk reconciliation are tested with simulated Stripe responses and isolated SQL. A full separate deployed sandbox acceptance test is still required.
- The sandbox ledger is separate from the live paid AI entitlement ledger, so a test invoice cannot unlock real Gemini use. Sandbox credits are displayed as an included test allowance only; the sandbox does not generate AI or debit live credits.

## Flow

1. Only a signed-in, explicitly allowed tester on the sandbox web origin can open the test payment UI (`?aiPreview=1&aiBillingSandbox=1`). The button appears on the syllabus card; nothing changes on the ordinary Study Campus pages.
2. On plan choice the backend creates one durable order per user, records the fixed server catalog and expiry, then creates a Stripe Checkout Session with a stable idempotency key. A repeat click reuses the saved session. Uncertain expired operations need reconciliation; don't blindly create a replacement. Stripe picks eligible payment methods dynamically.
3. On success or cancel redirect the UI cleans the query marker and calls the authenticated refresh route. It does not treat the redirect as proof of payment. Stripe signed lifecycle events and authenticated refresh both retrieve fresh Stripe objects.
4. Only a confirmed active subscription and a matching current, fully paid, non-prorated monthly invoice with exact Stripe price, customer, period, amount, successful PaymentIntent and captured non-refunded/non-disputed charge can grant the separate sandbox paid period.
5. The DB checks compare-and-set order version, one period per invoice, no overlap, event idempotency and revocation. Failed payments suspend the period, a paid new period creates one new allowance, terminal cancellation closes the old order, and refunds/disputes/early fraud block the underlying charge even if the risk event preceded the invoice. The risk table receives minimal sandbox charge IDs; it never modifies tutor payments. Restoration after a blocked charge requires manual review.
6. Students can open their own customer portal. Scheduled cancellation retains the paid period; effective cancellation closes it. No client-side entitlement writes.

## Before separate sandbox deployment

- The connected Supabase organization has only the production project. Use a separate test project/preview origin, with a cost quote and owner's approval if needed. Do not copy production student data. Staged SQL `docs/ai-billing-sandbox-proposed.sql` is review-only; use a CLI-generated migration after isolated validation. Add a fictional authenticated tester and short-lived entry in `ai_billing_sandbox.testers`. Enable its independent settings flag only in that test project.
- Install a dedicated, minimally scoped Stripe **restricted test key** and webhook signing secret directly into the separate Supabase Edge secrets (never in source code or chat). Required secret names: `AI_BILLING_TEST_STRIPE_KEY`, `AI_BILLING_TEST_WEBHOOK_SECRET`, `AI_BILLING_SANDBOX_PROJECT_URL`, `AI_BILLING_SANDBOX_ORIGIN`, `AI_BILLING_SANDBOX_ENABLED=yes`. No production Stripe or Gemini key needed. The SDK is pinned to a current major/version; validate the real dependency and Stripe API version in the deployed sandbox.
- Deploy `ai-subscription-billing` with JWT verification and `ai-subscription-webhook` with Stripe signature verification. Configure a *sandbox-only* webhook endpoint with Stripe snapshot events: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired, invoice.paid, invoice.payment_failed, invoice.voided, invoice.marked_uncollectible, invoice.payment_action_required, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, customer.subscription.paused, customer.subscription.resumed, charge.dispute.created, charge.refunded, radar.early_fraud_warning.created.
- Use explicit role grants and RLS verification. Confirm that the standard tutor webhook stays unchanged. Because webhook processing is asynchronous, configure failed-delivery monitoring and reconciliation, including expired or unknown checkout operations. Test the complete signup-to-credit flow and customer portal with test accounts, a real signed webhook and test-clock renewal. Test failures, risk, repeated calls, stale events, lost webhook, and no free access. Do not launch until the checks pass.

## Production prerequisites (not activated)

- Review Google Gemini paid service requirements for EEA, UK and Switzerland, age eligibility, privacy and allowed data; confirm paid provider billing. Establish tax obligations/registrations for the UK company and target countries, Stripe Tax, payment and Billing fees and final tax-inclusive pricing. No tax registration or live payment configuration has been changed. Keep keys environment-specific and secret.
- Build and verify a separately reviewed **live-mode** reconciler with live prices, verified payment events and narrowly scoped entitlement writing. Do not reuse sandbox payment evidence or its config in production. Determine capacity/admission and actual provider spend caps before sales. Test credit debit/settlement, renewals, cancellation, refunds and chargebacks in a full acceptance environment. Enable production only after explicit approval.
