# Supabase Auth email templates

Supabase sends its own emails for sign-up confirmation, password reset, etc. They are edited in the
dashboard (Authentication → Emails → Templates), not deployed from this repo. The files here are the
exact text pasted into the dashboard, kept so changes are reviewed and can be restored.

| Dashboard template | Subject                         | Body                 |
|--------------------|---------------------------------|----------------------|
| Confirm sign up    | `confirm-signup.subject.txt`    | `confirm-signup.html`|
| Magic link         | `magic-link.subject.txt`        | `magic-link.html`    |
| Reset password     | `reset-password.subject.txt`    | `reset-password.html`|

## Languages

One template serves every language. The website saves the visitor's language in the account at
sign-up (`user_metadata.ui_locale`, only on non-English pages), and the template picks the version:

    {{ if eq (printf "%v" .Data.ui_locale) "ar" }} …Arabic… {{ else }} …English, unchanged… {{ end }}

`printf "%v"` keeps this safe when an account has no language saved (it renders English).
The English half of all three comes from the shared email design (`supabase/functions/_shared/email`):
`node --experimental-strip-types scripts/build-auth-emails.mts`. The Arabic half of `confirm-signup` and
`magic-link` comes from `scripts/build-email-templates.py`; after running that, always run the first script too. Their
language follows the page the code was asked for on, not the saved account language: Arabic pages use the return
address `auth-callback.html?lang=ar`, which must be on the allowed redirect list. The English picture is
`email/s-night.jpg`, the Arabic one `email-campus.jpg`.

Sign-up and sign-in use a 6-digit code (`{{ .Token }}`): new addresses get "Confirm sign up", existing
accounts get "Magic link". Authentication → Emails must keep the code length at 6.

The other Supabase templates (invite, change email, reauthentication) are not used by
the site and keep Supabase's defaults. `reset-password-email-template.html` in the repo root is an
older draft; the live reset email is `supabase/templates/reset-password.html`.
