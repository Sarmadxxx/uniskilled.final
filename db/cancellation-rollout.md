# Stripe session cancellation rollout

1. In staging apply supabase/migrations/20261221220000_reconcile_cancellation.sql. Check the service role can execute the function and authenticated users cannot.
2. Deploy stripe-webhook. Add refund.created, refund.updated, refund.failed, charge.refunded, charge.dispute.created, charge.dispute.closed and checkout.session.async_payment_succeeded alongside the existing events on the matching sandbox endpoint. Verify the destination and signing secret belong to the staging environment.
3. Deploy cancel-session. Exercise a discounted booking, a delayed refund and duplicate delivery. Verify one credit restoration, two in-app notices and no payout. A pending refund returns a support message until the event settles. Webhook-only completion sends in-app notices without email.
4. Inspect refund_processing rows against Stripe. A timeout before Stripe creates a refund can leave a claim without an event. Check provider history before manually resolving any such claim. An already completed session or mismatched total requires review. Replay failed deliveries only after resolving the cause. Never automatically repeat a refund using a new key.
5. Verify the same event coverage separately before live rollout. To roll back, revert cancel-session first and retain the webhook and function until outstanding claims settle.

For a local transaction test, replace the marker line in tests/db/cancellation-local.sql with the migration contents and run against a disposable empty PostgreSQL database only.

## Tutor payout rollout

Apply 20261221230000_claim_tutor_payout.sql in staging before deploying release-tutor-payout. Deploy the updated stripe-webhook and create-stripe-checkout as well. Verify the platform key can read GET /v1/balance_settings with Stripe-Account for each active connected account. Confirm manual scheduling in Stripe before enabling checkout. A failed lookup blocks card checkout and automated release. Audit existing balances separately, since these checks cannot prevent automatic Stripe payouts if settings change between checks.

The first hourly run strictly after 48 hours may claim a payment. The clock starts at completion or the eligible late cancellation. Flagged payments, including won chargebacks, require review and flag clearance. Check provider and dispute records before clearing flags. An ambiguous Stripe or PayPal response leaves the claim in releasing. Reconcile against the provider reference and payment ID before considering any retry. A released record means the payout was submitted. Bank settlement and later payout failures require separate monitoring.

Test tests/db/payout-local.sql only on an empty disposable database with the claim migration inserted at its marker. Verify the staging job skips open disputes and refund claims. Exercise a provider timeout and confirm no second submission.
