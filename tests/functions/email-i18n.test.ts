// The reader's email language, and the English phrases other server functions pass in (send-email/i18n.ts + ar.ts).
// The emails themselves, in both languages, are tested in email-design.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailLang, makeT, localizeEnglishDate, localizeSentence } from '../../supabase/functions/send-email/i18n.ts';

test('the email language is the one chosen on the website, English otherwise', () => {
  assert.equal(emailLang('ar'), 'ar');
  assert.equal(emailLang('AR'), 'ar');
  for (const v of [undefined, null, '', 'en', 'xx', 'de']) assert.equal(emailLang(v), 'en');   // not offered by email yet
});

test('dates and outcome sentences from other server functions are shown in Arabic', () => {
  const t = makeT('ar');
  assert.equal(localizeEnglishDate('Thursday, 26 November 2026', 'ar', t), 'الخميس، 26 نوفمبر 2026');
  assert.equal(localizeEnglishDate('19:00 (Berlin time)', 'ar', t), '19:00 (بتوقيت Berlin)');
  assert.equal(localizeEnglishDate('Friday 13 November at 09:00 (Berlin time)', 'ar', t), 'الجمعة 13 نوفمبر الساعة 09:00 (بتوقيت Berlin)');
  assert.equal(localizeEnglishDate('Thursday, 26 November 2026', 'en', makeT('en')), 'Thursday, 26 November 2026');
  assert.equal(localizeSentence('The student has been fully refunded.', 'ar', t), 'أُعيد المبلغ كاملًا إلى الطالب.');
  assert.equal(localizeSentence('The student has been refunded 15.00 EUR.', 'ar', t), 'أُعيد مبلغ \u200E15.00 EUR\u200E إلى الطالب.');
  assert.equal(localizeSentence('Something else.', 'ar', t), 'Something else.');
});
