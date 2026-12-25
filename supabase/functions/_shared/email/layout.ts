// One content model, one design. Tables and inline styles only, so old mail programs show it correctly.
// The picture fades into the header colour (scenes.py), so logo and headline are real text that survives blocked images.
// Every value arriving here is already HTML-escaped.
import type { Brand } from './brand.ts'; import { sceneFor, STEP } from './look.ts';

export type Tone = 'info' | 'good' | 'wait' | 'stop' | 'plain';
export type Lesson = { weekday: string; day: string; month: string; date: string; time: string; subject: string; person: string; who: string; len: string; group: boolean };
export type Mail = {
  type?: string; subject: string; preview: string; tone: Tone; status: string; title: string; hello?: string; body: string[];
  code?: string; lesson?: Lesson | null; lessonTitle?: string; cal?: { google: string; ics: string } | null;
  ledger?: { title: string; rows: [string, string][]; total?: [string, string] };
  facts?: [string, string][]; note?: { title: string; text: string; tone?: Tone };
  agenda?: { what: string; when: string; late?: boolean }[]; agendaTitle?: string; stats?: [string, string][];
  features?: { file: string; alt: string; title: string; text: string }[]; html?: string; steps?: string[]; stepsTitle?: string;
  cta?: { label: string; url: string }; link?: { label: string; url: string };
  fine?: string[]; ref?: string; why: string; settings?: string; admin?: boolean;
};
const TONE: Record<Tone, { on: string; ink: string; bg: string; line: string; dBg: string; dLine: string }> = {
  info: { on: '#a9c8ff', ink: '#1457d6', bg: '#eef4ff', line: '#cfe0ff', dBg: '#16264f', dLine: '#2b4485' },
  good: { on: '#86e3bf', ink: '#0b7a55', bg: '#eaf8f2', line: '#bfe8d7', dBg: '#0f332a', dLine: '#1f5b4a' },
  wait: { on: '#ffd391', ink: '#8a5200', bg: '#fff6e3', line: '#f6dca6', dBg: '#3a2b0d', dLine: '#6a5120' },
  stop: { on: '#ffbdb7', ink: '#b3261e', bg: '#fdf0ef', line: '#f4ccc8', dBg: '#43191a', dLine: '#74302f' },
  plain: { on: '#c9d6f2', ink: '#3d4a68', bg: '#f3f6fb', line: '#dbe3ef', dBg: '#1b2646', dLine: '#33426c' },
};
const SANS_EN = "Manrope,'Segoe UI',-apple-system,BlinkMacSystemFont,'Helvetica Neue',Helvetica,Arial,sans-serif";
const SANS_AR = "'IBM Plex Sans Arabic','Segoe UI',Tahoma,'Geeza Pro',Arial,sans-serif";
const SERIF_EN = "'Source Serif 4',Georgia,'Times New Roman',serif";
export const strip = (h: string) => h.replace(/<br\s*\/?>/gi, '\n').replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, '$2 ($1)').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim();
// Words the design itself adds.
export const LABELS: Record<string, Record<string, string>> = {
  en: { s1: 'Requested', s2: 'Accepted', s3: 'Paid', s4: 'Lesson', time: 'Time', length: 'Length', where: 'Where', online: 'Online', group: 'Group lesson', room: 'Lesson room', none: 'Not set', code: 'Your code', next: 'What happens next', cal: 'Add it to your calendar', google: 'Google', apple: 'Apple or Outlook',
    ask: 'Questions? Just reply.', team: 'This email reaches our team.', ref: 'Your booking reference is', change: 'Change or turn off this email', terms: 'Terms', refund: 'Refund Policy', privacy: 'Privacy', with: 'With', course: 'Course', date: 'Date', stop: '.' },
  ar: { s1: 'الطلب', s2: 'القبول', s3: 'الدفع', s4: 'الجلسة', time: 'الوقت', length: 'المدة', where: 'المكان', online: 'عبر الإنترنت', group: 'جلسة جماعية', room: 'غرفة الدرس', none: 'غير محددة', code: 'رمزك', next: 'الخطوات التالية', cal: 'أضفها إلى تقويمك', google: 'Google', apple: 'Apple أو Outlook',
    ask: 'لديك سؤال؟ يكفي أن ترد على هذه الرسالة.', team: 'تصل رسالتك إلى فريقنا مباشرة.', ref: 'رقم حجزك هو', change: 'تعديل هذه الرسائل أو إيقافها', terms: 'الشروط', refund: 'سياسة استرداد المبلغ', privacy: 'الخصوصية', with: 'مع', course: 'المادة', date: 'التاريخ', stop: '.' },
};
const LEGAL_AR = 'UNISKILLED LTD، شركة مسجّلة في إنجلترا وويلز برقم 17574736. العنوان المسجّل:<br><span dir="ltr">65 London Wall, London EC2M 5TU, United Kingdom</span>';
const T = (inner: string, style = '', cls = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${cls ? ` class="${cls}"` : ''} style="border-collapse:separate;${style}">${inner}</table>`;
const initials = (n: string) => n.replace(/&[^;]+;/g, '').trim().split(/\s+/).filter(Boolean).map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();

export function renderHtml(m: Mail, b: Brand, lang = 'en', dir: 'ltr' | 'rtl' = 'ltr'): string {
  const ar = lang === 'ar', W = LABELS[ar ? 'ar' : 'en'], SANS = ar ? SANS_AR : SANS_EN, SERIF = ar ? SANS_AR : SERIF_EN, HW = ar ? 700 : 600, legal = ar && b.id === 'uniskilled' ? LEGAL_AR : b.legal;
  const t = TONE[m.tone], navy = b.navy, start = dir === 'rtl' ? 'right' : 'left', end = dir === 'rtl' ? 'left' : 'right';
  const INK = '#0f2460', TXT = '#2c3956', SOFT = '#55617c', LINE = '#dbe3ef', asset = `${b.assets || b.site + '/email'}/`;
  const p = (s: string, css = '') => `<p class="ink2" style="margin:0 0 18px;font-size:17px;line-height:1.6;color:${TXT};${css}">${s}</p>`;
  const h2 = (s: string, css = '') => `<h2 class="ink" style="margin:0 0 14px;font-family:${SERIF};font-size:22px;line-height:1.3;font-weight:${HW};color:${INK};${css}">${s}</h2>`;
  const small = (s: string) => `<span class="soft" style="display:block;font-size:14px;line-height:1.4;color:${SOFT};">${s}</span>`;
  const big = (s: string) => `<span class="ink" style="display:block;margin-top:2px;font-size:16px;line-height:1.4;font-weight:700;color:${INK};">${s}</span>`;

  // Booking progress: four bars with labels
  const at = m.type ? STEP[m.type] || 0 : 0;
  const progress = at ? T(`<tr>${[W.s1, W.s2, W.s3, W.s4].map((s, i) => { const done = i < at; return `<td width="25%" valign="top" style="padding:0;padding-${end}:${i < 3 ? 6 : 0}px;">${T(`<tr><td class="${done ? 'pd' : 'po'}" height="6" bgcolor="${done ? b.action : '#dbe3ef'}" style="height:6px;line-height:6px;font-size:0;background-color:${done ? b.action : '#dbe3ef'};border-radius:3px;">&nbsp;</td></tr>`)}<span class="${done ? 'ink' : 'soft'}" style="display:block;margin-top:8px;font-size:14px;line-height:1.3;font-weight:${done ? 700 : 500};color:${done ? INK : SOFT};">${s}</span></td>`; }).join('')}</tr>`, 'margin:0 0 28px;') : '';

  // The lesson ticket: date, course, person, then time, length and place, then the money
  const money = m.ledger?.total, moneyRows = (m.ledger?.rows || []).filter(([, v]) => v);
  const receipt = m.ledger ? `${moneyRows.map(([k, v]) => `<tr><td class="soft" align="${start}" style="padding:0 0 8px;font-size:15px;line-height:1.4;color:${SOFT};">${k}</td><td class="ink" align="${end}" style="padding:0 0 8px;font-size:15px;line-height:1.4;font-weight:600;color:${INK};">${v}</td></tr>`).join('')}${money ? `<tr><td class="ink" align="${start}" valign="middle" style="font-size:16px;line-height:1.3;font-weight:700;color:${INK};">${money[0]}</td><td class="ink" align="${end}" valign="middle" style="font-family:${SERIF};font-size:30px;line-height:1.15;font-weight:600;color:${INK};">${money[1]}</td></tr>` : ''}` : '';
  const x = m.lesson, tint = '#f6f9fe', who = x?.who || '', len = x?.len || '';
  const [clock, zone] = x ? [x.time.split(/[,،] /)[0], x.time.split(/[,،] /).slice(1).join(' ')] : ['', ''];
  const cut = `border-top:2px dashed #c5d2e8;`;
  const ticket = x ? (m.lessonTitle ? h2(m.lessonTitle) : '') + T(`<tr><td class="tk px2" bgcolor="${tint}" style="background-color:${tint};border:1px solid ${LINE};border-radius:16px;padding:22px 22px 20px;">
    ${T(`<tr>${x.day ? `<td width="104" valign="top" style="width:104px;">${T(`<tr><td class="tile" align="center" bgcolor="${navy}" style="background-color:${navy};border-radius:12px;padding:11px 4px 13px;"><span style="display:block;font-size:14px;line-height:1.3;font-weight:600;color:#cfe0ff;">${x.weekday}</span><span style="display:block;font-family:${SERIF};font-size:42px;line-height:1.05;font-weight:600;color:#ffffff;">${x.day}</span><span style="display:block;font-size:14px;line-height:1.3;font-weight:600;color:#cfe0ff;">${x.month}</span></td></tr>`)}</td>` : ''}
      <td valign="middle" style="padding-${start}:${x.day ? 20 : 0}px;"><span class="ink" style="display:block;font-family:${SERIF};font-size:25px;line-height:1.2;font-weight:600;color:${INK};">${x.subject}</span>
      ${x.person ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr><td class="av" width="38" height="38" align="center" valign="middle" bgcolor="${b.action}" style="width:38px;height:38px;background-color:${b.action};border-radius:19px;font-size:14px;line-height:38px;font-weight:700;color:#ffffff;">${initials(x.person)}</td><td valign="middle" style="padding-${start}:11px;">${small(who)}<span class="ink" style="display:block;font-size:16px;line-height:1.3;font-weight:700;color:${INK};">${x.person}</span></td></tr></table>` : ''}</td></tr>`)}
    ${T(`<tr><td colspan="3" class="cut" style="padding-top:20px;font-size:0;line-height:0;">&nbsp;</td></tr><tr>
      ${clock ? `<td class="cut ft" valign="top" width="40%" style="${cut}padding:16px 0 0;padding-${end}:8px;">${small(W.time)}${big(clock)}${zone ? small(zone) : ''}</td>` : ''}
      <td class="cut ft" valign="top" width="27%" style="${cut}padding:16px 0 0;padding-${end}:8px;">${small(W.length)}${big(len.replace('minutes', 'min') || W.none)}</td>
      <td class="cut ft" valign="top" style="${cut}padding:16px 0 0;">${small(W.where)}${big(W.online)}${small(x.group ? W.group : W.room)}</td></tr>`)}
    ${receipt ? T(`<tr><td colspan="2" style="padding-top:18px;font-size:0;line-height:0;">&nbsp;</td></tr><tr><td colspan="2" class="cut" style="${cut}padding-top:16px;font-size:0;line-height:0;">&nbsp;</td></tr>${receipt}`) : ''}
  </td></tr>`, 'margin:0 0 26px;') : '';
  const statement = !x && receipt ? T(`<tr><td class="tk px2" bgcolor="${tint}" style="background-color:${tint};border:1px solid ${LINE};border-radius:16px;padding:22px 24px 20px;">${T(receipt)}</td></tr>`, 'margin:0 0 26px;') : '';

  const fl = (m.facts || []).filter(([, v]) => v);
  const facts = fl.length ? T(fl.map(([k, v], i) => { const l = i < fl.length - 1 ? `border-bottom:1px solid ${LINE};` : ''; return `<tr><td class="soft line" align="${start}" valign="top" style="padding:13px 0;padding-${end}:14px;${l}font-size:15px;line-height:1.45;color:${SOFT};">${k}</td><td class="ink line" align="${end}" valign="top" style="padding:13px 0;${l}font-size:16px;line-height:1.45;font-weight:700;color:${INK};">${v}</td></tr>`; }).join(''), `margin:0 0 24px;border-top:1px solid ${LINE};border-bottom:1px solid ${LINE};`, 'line') : '';
  const nt = m.note ? TONE[m.note.tone || m.tone] : t;
  const note = m.note ? T(`<tr><td class="n-${m.note.tone || m.tone} px2" bgcolor="${nt.bg}" style="background-color:${nt.bg};border:1px solid ${nt.line};border-radius:16px;padding:20px 24px;"><p class="ink" style="margin:0 0 5px;font-family:${SERIF};font-size:21px;line-height:1.3;font-weight:600;color:${INK};">${m.note.title}</p><p class="ink2" style="margin:0;font-size:16px;line-height:1.55;color:${TXT};">${m.note.text}</p></td></tr>`, 'margin:0 0 26px;') : '';
  const code = m.code ? T(`<tr><td class="tk" align="center" bgcolor="${tint}" style="background-color:${tint};border:1px solid ${LINE};border-radius:16px;padding:24px 10px 26px;"><span class="soft" style="display:block;font-size:15px;line-height:1.4;color:${SOFT};">${W.code}</span><span dir="ltr" class="ink code" style="display:block;margin-top:4px;font-family:${SANS};font-size:52px;line-height:1.1;font-weight:800;letter-spacing:9px;color:${INK};">${m.code}</span></td></tr>`, 'margin:0 0 26px;') : '';
  const chip = (a: { when: string; late?: boolean }) => { const k: Tone = a.late ? 'wait' : /today|tomorrow/.test(a.when) ? 'info' : 'plain', c = TONE[k]; return `<span class="n-${k} c-${k}" style="display:inline-block;background-color:${c.bg};border:1px solid ${c.line};border-radius:15px;padding:4px 12px;font-size:14px;line-height:1.4;font-weight:700;color:${c.ink};white-space:nowrap;">${a.when}</span>`; };
  const agenda = m.agenda?.length ? (m.agendaTitle ? h2(m.agendaTitle, 'margin-top:4px;') : '') + T(m.agenda.map((a, i, all) => { const l = i < all.length - 1 ? `border-bottom:1px solid ${LINE};` : '', [w, c] = a.what.split(/, (?=[^,]*$)/); return `<tr><td class="line" valign="middle" style="padding:16px 0;padding-${end}:12px;${l}"><span class="ink" style="display:block;font-size:17px;line-height:1.35;font-weight:700;color:${INK};">${w}</span>${c ? small(c) : ''}</td><td class="line" align="${end}" valign="middle" style="padding:16px 0;${l}">${chip(a)}</td></tr>`; }).join(''), `margin:0 0 26px;border-top:1px solid ${LINE};border-bottom:1px solid ${LINE};`, 'line') : '';
  const stats = m.stats?.length ? T(`<tr>${m.stats.map(([n, l], i, a) => `<td class="st" width="${Math.floor(100 / a.length)}%" align="${start}" valign="top" style="padding:0;padding-${end}:10px;"><span class="ink" style="display:block;font-family:${SERIF};font-size:38px;line-height:1.05;font-weight:600;color:${INK};">${n.replace(/ of (\d+)$/, '<span class="soft" style="font-size:20px;color:' + SOFT + ';">/$1</span>')}</span><span class="soft" style="display:block;margin-top:5px;font-size:14px;line-height:1.35;color:${SOFT};">${l}</span></td>`).join('')}</tr>`, 'margin:0 0 30px;') : '';
  const features = m.features?.length ? (m.stepsTitle ? h2(m.stepsTitle, 'margin-top:10px;') : '') + m.features.map((f) => T(`<tr><td class="stk" width="216" valign="middle" style="width:216px;padding:0 0 20px;"><img src="${asset}${f.file}.jpg" width="216" height="151" alt="${f.alt}" style="display:block;width:100%;max-width:216px;height:auto;border:0;border-radius:12px;"></td><td class="stk" valign="middle" style="padding:0 0 20px;padding-${start}:22px;"><span class="ink" style="display:block;font-family:${SERIF};font-size:20px;line-height:1.3;font-weight:600;color:${INK};">${f.title}</span><span class="ink2" style="display:block;margin-top:5px;font-size:16px;line-height:1.5;color:${TXT};">${f.text}</span></td></tr>`)).join('') : '';
  const st = m.steps || [];
  const steps = st.length ? h2(m.stepsTitle || W.next, 'margin-top:6px;') + T(st.map((s, i) => `<tr>${st.length > 1 ? `<td width="44" valign="top" style="width:44px;padding:0 0 14px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="num" width="30" height="30" align="center" bgcolor="#e4edff" style="width:30px;height:30px;background-color:#e4edff;border-radius:15px;font-size:15px;line-height:30px;font-weight:800;color:${INK};">${i + 1}</td></tr></table></td>` : ''}<td class="ink2" valign="top" style="padding:3px 0 14px;font-size:16px;line-height:1.55;color:${TXT};">${s}</td></tr>`).join(''), 'margin:0 0 12px;') : '';
  const cta = m.cta ? T(`<tr><td style="padding:0 0 ${m.link || m.cal ? 14 : 32}px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" class="bt"><tr><td class="btn" align="center" bgcolor="${b.action}" style="background-color:${b.action};border-radius:12px;mso-padding-alt:17px 34px;"><a href="${m.cta.url}" style="display:inline-block;padding:17px 34px;font-size:17px;line-height:1.3;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">${m.cta.label}</a></td></tr></table></td></tr>`) : '';
  const ghost = (u: string, s: string) => `<td class="gh" align="center" style="border:1px solid #b9c8e2;border-radius:10px;mso-padding-alt:11px 18px;"><a class="ink" href="${u}" style="display:inline-block;padding:11px 18px;font-size:15px;line-height:1.3;font-weight:700;color:${INK};text-decoration:none;">${s}</a></td>`;
  const cal = m.cal ? `<p class="soft" style="margin:0 0 8px;font-size:15px;line-height:1.4;color:${SOFT};">${W.cal}</p><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px;border-collapse:separate;"><tr>${ghost(m.cal.google, W.google)}<td width="10">&nbsp;</td>${ghost(m.cal.ics, W.apple)}</tr></table>` : '';
  const link = m.link ? p(`<a class="lk" href="${m.link.url}" style="color:${b.action};font-weight:700;">${m.link.label}</a>`, 'margin-bottom:30px;font-size:16px;') : '';
  const fine = (m.fine || []).filter(Boolean).map((s) => `<p class="soft" style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${SOFT};">${s}</p>`).join('');

  const sc = m.type ? sceneFor(m.type) : null;
  const logo = `<a href="${b.site}" style="text-decoration:none;"><img src="${b.logoOnDark}" width="${b.logoW}" height="${b.logoH}" alt="${b.logoAlt}" style="display:block;width:${b.logoW}px;height:${b.logoH}px;border:0;font-size:22px;font-weight:800;color:#ffffff;"></a>`;
  const nv = `bgcolor="${navy}" class="nv px" style="background-color:${navy};`;
  // One single cell in the header colour, so no hairline can show between logo, picture and headline.
  const head = `<tr><td bgcolor="${navy}" class="nv" style="background-color:${navy};border-radius:18px 18px 0 0;padding:0;">${T(`<tr><td class="px"${ar ? ' dir="ltr" align="left"' : ''} style="padding:26px 40px ${sc ? 14 : 6}px;">${logo}</td></tr>
    ${sc ? `<tr><td style="padding:0;font-size:0;line-height:0;"><img src="${asset}${b.scenes?.[sc.file] || sc.file}.jpg" width="600" height="${sc.h}" alt="${sc.alt}" style="display:block;width:100%;max-width:600px;height:auto;border:0;font-size:14px;line-height:1.4;color:#cfe0ff;"></td></tr>` : ''}
    <tr><td class="px" style="padding:${sc ? 6 : 20}px 40px 34px;"><p style="margin:0 0 10px;font-size:16px;line-height:1.4;font-weight:700;color:${t.on};">${m.status}</p><h1 style="margin:0;font-family:${SERIF};font-size:${ar ? 33 : 38}px;line-height:${ar ? 1.35 : 1.14};font-weight:${HW};color:#ffffff;">${m.title}</h1></td></tr>`, 'border-spacing:0;')}</td></tr>`;
  const calm = ['stop', 'plain'].includes(m.tone) || /dispute|payment_under/.test(m.type || '');
  const words = `${m.hello ? p(m.hello) : ''}${m.body.map((s) => p(s)).join('')}`;
  const content = `${progress}${words}${code}${stats}${m.html || ''}${calm ? note : ''}${ticket}${statement}${agenda}${facts}${calm ? '' : note}${cta}${cal}${link}${features}${steps}${fine}`;
  const fa = (u: string, s: string) => `<a href="${u}" style="color:#ffffff;text-decoration:underline;">${s}</a>`;
  const ft = (s: string) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#c9d6f2;">${s}</p>`;
  const foot = `<tr><td ${nv}border-radius:0 0 18px 18px;padding:30px 40px 24px;">
    <p style="margin:0 0 4px;font-family:${SERIF};font-size:21px;line-height:1.3;font-weight:600;color:#ffffff;">${m.admin ? 'For the UniSkilled team' : W.ask}</p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#c9d6f2;">${m.admin ? 'Internal message, not visible to users.' : `${W.team}${m.ref ? ` ${W.ref} <strong dir="ltr" style="color:#ffffff;">${m.ref}</strong>.` : ''}`}</p>
    ${T(`<tr><td style="border-top:1px solid #3b4f8a;padding-top:18px;">${ft(`${m.why}${m.settings ? ` ${fa(m.settings, W.change)}.` : ''}`)}${m.admin ? '' : ft(`${fa(b.site + '/legal.html#terms', W.terms)} &nbsp;&nbsp; ${fa(b.site + '/legal.html#refund', W.refund)} &nbsp;&nbsp; ${fa(b.site + '/legal.html#privacy', W.privacy)}`)}${ft(`${b.poweredBy ? b.poweredBy + ' ' : ''}${legal}`)}</td></tr>`)}</td></tr>`;

  const D = `.bg{background-color:#070d20!important}.card{background-color:#121b38!important}.ink{color:#f2f5fc!important}.ink2{color:#d5dcec!important}.soft{color:#aab5cd!important}.lk,.card .ink2 a,.card .soft a{color:#8fb8ff!important}.line{border-color:#2f3c62!important}.cut{border-color:#42517d!important}.tk{background-color:#18234a!important;border-color:#33426c!important}.tile{background-color:#2a3f86!important}.gh{border-color:#5a6b9a!important}.num{background-color:#2a3f86!important;color:#ffffff!important}.btn,.av,.pd{background-color:#2f6df0!important}.po{background-color:#33426c!important}`
    + (Object.keys(TONE) as Tone[]).map((k) => `.n-${k}{background-color:${TONE[k].dBg}!important;border-color:${TONE[k].dLine}!important}.c-${k}{color:${TONE[k].on}!important}`).join('');
  const O = D.replace(/(^|\})\./g, '$1[data-ogsc] .').replace(/,\.(?=[a-z])/g, ',[data-ogsc] .');
  return `<!doctype html>
<html lang="${lang}" dir="${dir}" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no"><title>${m.subject}</title>
<!--[if mso]><style>table{border-collapse:collapse}td,p,a,span{font-family:Arial,sans-serif!important}h1,h2{font-family:Georgia,serif!important}</style><![endif]-->
<style>:root{color-scheme:light dark;supported-color-schemes:light dark}body{margin:0;padding:0;-webkit-text-size-adjust:100%}
@media (max-width:480px){.wrap{padding:0!important}.nv{border-radius:0!important}.px{padding-left:22px!important;padding-right:22px!important;border-radius:0!important}.px2{padding-left:16px!important;padding-right:16px!important}h1{font-size:30px!important}.bt{width:100%!important}.btn a{display:block!important}.code{font-size:42px!important;letter-spacing:6px!important}.st{display:inline-block!important;width:46%!important;padding-bottom:20px!important}.stk{display:block!important;width:100%!important;padding-left:0!important;padding-right:0!important;padding-bottom:14px!important}.stk img{max-width:100%!important}}
@media (prefers-color-scheme:dark){${D}}
${O}</style></head>
<body class="bg" style="margin:0;padding:0;background-color:#e9eef7;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${m.preview}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#e9eef7" style="background-color:#e9eef7;"><tr><td class="wrap" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto;font-family:${SANS};text-align:${start};">
${head}<tr><td class="card px" bgcolor="#ffffff" style="background-color:#ffffff;padding:34px 40px 26px;">${content}</td></tr>${foot}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

export function renderText(m: Mail, b: Brand, lang = 'en'): string {
  const ar = lang === 'ar', W = LABELS[ar ? 'ar' : 'en'];
  const o: string[] = [strip(m.title), ''];
  if (m.hello) o.push(strip(m.hello), '');
  m.body.forEach((s) => o.push(strip(s), ''));
  if (m.code) o.push(m.code, '');
  if (m.stats) { m.stats.forEach(([n, l]) => o.push(`${strip(n)} ${strip(l)}`)); o.push(''); }
  if (m.lesson) { const x = m.lesson; if (m.lessonTitle) o.push(m.lessonTitle + ':'); o.push(...[[W.course, x.subject], [x.who || W.with, x.person], [W.date, x.date], [W.time, x.time], [W.length, x.len]].filter(([, v]) => v).map(([k, v]) => `${k}: ${strip(v)}`), ''); }
  if (m.agenda?.length) { if (m.agendaTitle) o.push(m.agendaTitle + ':'); m.agenda.forEach((a) => o.push(`- ${strip(a.what)}: ${strip(a.when)}`)); o.push(''); }
  if (m.ledger) { o.push(m.ledger.title + ':'); [...m.ledger.rows, ...(m.ledger.total ? [m.ledger.total] : [])].filter(([, v]) => v).forEach(([k, v]) => o.push(`${strip(k)}: ${strip(v)}`)); o.push(''); }
  if (m.facts) { m.facts.filter(([, v]) => v).forEach(([k, v]) => o.push(`${strip(k)}: ${strip(v)}`)); o.push(''); }
  if (m.note) o.push(strip(m.note.title), strip(m.note.text), '');
  if (m.cta) o.push(`${strip(m.cta.label)}: ${strip(m.cta.url)}`, '');
  if (m.cal) o.push(`${ar ? 'تقويم Google' : 'Google Calendar'}: ${m.cal.google}`, `${W.apple}: ${m.cal.ics}`, '');
  if (m.link) o.push(`${strip(m.link.label)}: ${strip(m.link.url)}`, '');
  if (m.features) { o.push((m.stepsTitle || '') + ':'); m.features.forEach((f) => o.push(`- ${strip(f.title)}: ${strip(f.text)}`)); o.push(''); }
  if (m.steps?.length) { o.push((m.stepsTitle || W.next) + ':'); m.steps.forEach((s, i) => o.push(m.steps!.length > 1 ? `${i + 1}. ${strip(s)}` : strip(s))); o.push(''); }
  (m.fine || []).filter(Boolean).forEach((s) => o.push(strip(s), ''));
  if (!m.admin) o.push(`${W.ask}${m.ref ? ` ${W.ref} ${m.ref}` : ''}`, '');
  o.push(`${b.name}, ${b.site}`, strip(m.why) + (m.settings ? ` ${W.change}: ${m.settings}` : ''), ar && b.id === 'uniskilled' ? strip(LEGAL_AR) : b.legal);
  return o.join('\n');
}
