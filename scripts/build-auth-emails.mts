// Builds the Supabase sign-in and security emails, English and Arabic, from the shared email design.
// Run: node --experimental-strip-types scripts/build-auth-emails.mts
// Then paste each file into Supabase: Authentication > Emails (see supabase/templates/README.md).
import { writeFileSync } from 'node:fs';
import { mail, NO_FACTS } from '../supabase/functions/_shared/email/copy.ts';
import { renderHtml } from '../supabase/functions/_shared/email/layout.ts';
import { UNISKILLED } from '../supabase/functions/_shared/email/brand.ts';
const T = new URL('../supabase/templates/', import.meta.url);
// Codes follow the page they were asked for on; the others follow the language saved in the account.
const PAGE = '{{ if eq .RedirectTo "https://uniskilled.com/auth-callback.html?lang=ar" }}', ACCOUNT = '{{ if eq (printf "%v" .Data.ui_locale) "ar" }}';
for (const [file, type, isArabic] of [['confirm-signup', 'signup_code', PAGE], ['magic-link', 'signin_code', PAGE], ['reset-password', 'reset_password', ACCOUNT], ['password-changed', 'password_changed', ACCOUNT]]) {
  const d = { code: '{{ .Token }}', link: '{{ .ConfirmationURL }}' };
  const m = (lang: string) => mail(type, { f: { ...NO_FACTS }, d, raw: d, role: null, lang })!;
  const both = (ar: string, en: string) => `${isArabic}${ar}{{ else }}${en}{{ end }}`;
  writeFileSync(new URL(`${file}.html`, T), both(renderHtml(m('ar'), UNISKILLED, 'ar', 'rtl'), renderHtml(m('en'), UNISKILLED)));
  writeFileSync(new URL(`${file}.subject.txt`, T), both(m('ar').subject, m('en').subject));
}
