// Puts the current email design into the ENGLISH half of the three Supabase sign-in emails. The Arabic half is
// kept exactly as it is. Run: node --experimental-strip-types scripts/build-auth-emails.mts
// Then paste each file into Supabase: Authentication > Emails > Templates (see supabase/templates/README.md).
import { readFileSync, writeFileSync } from 'node:fs';
import { mail, NO_FACTS } from '../supabase/functions/_shared/email/copy.ts';
import { renderHtml } from '../supabase/functions/_shared/email/layout.ts';
import { UNISKILLED } from '../supabase/functions/_shared/email/brand.ts';
const T = new URL('../supabase/templates/', import.meta.url);
for (const [file, type] of [['confirm-signup', 'signup_code'], ['magic-link', 'signin_code'], ['reset-password', 'reset_password']]) {
  const d = { code: '{{ .Token }}', link: '{{ .ConfirmationURL }}' };
  const m = mail(type, { f: { ...NO_FACTS }, d, raw: d, role: null })!;
  for (const [name, en] of [[`${file}.html`, renderHtml(m, UNISKILLED)], [`${file}.subject.txt`, m.subject]]) {
    const old = readFileSync(new URL(name, T), 'utf8'), at = old.indexOf('{{ else }}');
    if (at < 0 || !old.trimEnd().endsWith('{{ end }}')) throw new Error(`${name}: language switch not found`);
    writeFileSync(new URL(name, T), old.slice(0, at) + '{{ else }}' + en + '{{ end }}');
  }
}
