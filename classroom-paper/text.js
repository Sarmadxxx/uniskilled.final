/* Text the classroom writes itself. English is written here in the code; on /ar/ and other language pages
 * the words come from locales/<lang>/page.classroom-next.json (see I18N.md). i18n.js is only on those pages. */
const RT = (key, en, v) => {
  if (window.I18N) return I18N.t('classroom-next.js.' + key, en, v);
  if (typeof en === 'object') en = v.count === 1 ? en.one : en.other;
  return en.replace(/\{\{(\w+)\}\}/g, (m, k) => (v && k in v ? v[k] : m));
};
