# Supabase Auth email templates

Supabase sends its own emails for sign-up confirmation, password reset, etc. They are edited in the
dashboard (Authentication → Emails → Templates), not deployed from this repo. The files here are the
exact text pasted into the dashboard, kept so changes are reviewed and can be restored.

| Dashboard template | Subject                         | Body                 |
|--------------------|---------------------------------|----------------------|
| Confirm sign up    | `confirm-signup.subject.txt`    | `confirm-signup.html`|
| Magic link         | `magic-link.subject.txt`        | `magic-link.html`    |
| Reset password     | `reset-password.subject.txt`    | `reset-password.html`|
| Password changed (security notification, must be switched on) | `password-changed.subject.txt` | `password-changed.html` |

## Languages

One template serves English and Arabic. Both halves come from the shared email design
(`supabase/functions/_shared/email`, texts in `copy.ts` and `copy-ar.ts`). Never edit the files here by hand; run

    node --experimental-strip-types scripts/build-auth-emails.mts

and paste the result into the dashboard. A test fails when these files are out of date.

- `reset-password` and `password-changed` follow the language saved in the account at sign-up
  (`user_metadata.ui_locale`). `printf "%v"` keeps this safe when none is saved (it renders English).
- `confirm-signup` and `magic-link` follow the page the code was asked for on: Arabic pages use the return
  address `auth-callback.html?lang=ar`, which must be on the allowed redirect list.

Sign-up and sign-in use a 6-digit code (`{{ .Token }}`): new addresses get "Confirm sign up", existing
accounts get "Magic link". Authentication → Emails must keep the code length at 6.

The other Supabase templates (invite, change email, reauthentication) are not used by
the site and keep Supabase's defaults. `reset-password-email-template.html` in the repo root is an
older draft; the live reset email is `supabase/templates/reset-password.html`.
