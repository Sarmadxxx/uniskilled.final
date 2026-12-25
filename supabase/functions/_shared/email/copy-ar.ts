// Every UniSkilled email in Arabic. Same cases, facts and rules as copy.ts; change both together.
// Formal register, Western digits. Glossary (as on the website): مدرّس tutor, طالب student, جلسة lesson/session,
// غرفة الدرس lesson room, استرداد المبلغ refund, تحويل الأرباح payout, لوحة التحكم dashboard, مراجعة review, الامتحان exam.
// Admin emails and the two Study Campus emails are English only (as those pages are) and are not written here.
import type { Mail, Lesson } from './layout.ts';
import type { Ctx } from './copy.ts';
import { UNISKILLED } from './brand.ts';

const first = (n: any) => String(n || '').trim().split(/\s+/)[0] || '';
const hi = (n: any) => (first(n) ? `مرحبًا ${first(n)}،` : 'مرحبًا،');
const q = (s: any) => encodeURIComponent(String(s || ''));
const quote = (s: any) => `«<span dir="auto">${s}</span>»`;
const L = (s: any) => `\u200E${s}\u200E`;
const REFUND_DAYS = 'يظهر المبلغ على البطاقة عادةً خلال 5 إلى 10 أيام عمل، بحسب البنك.';
const HOLD = 'نحوّل أرباحك بعد 48 ساعة من انعقاد الجلسة، ما لم يُبلَّغ عن أي مشكلة.';
const WHY_BOOKING = 'تصلك هذه الرسالة لأنها تخص جلسة حجزتها أو تدرّسها على UniSkilled.';
const WHY_ACCOUNT = 'تصلك هذه الرسالة لأنها تخص أمان حسابك على UniSkilled.';

export function writeAr(type: string, c: Ctx): Mail | null {
  const { f, d, raw, role } = c, b = c.b || UNISKILLED, S = b.site;
  const sid = raw?.sessionId ? q(raw.sessionId) : '';
  const of = f.subject ? `جلسة ${f.subject}` : 'الجلسة';               // "the Statistics II session"
  const mine = f.subject ? `جلسة ${f.subject}` : 'جلستك';
  const tutor = f.tutorName || 'مدرّسك', student = f.studentName || 'الطالب';
  const T1 = first(f.tutorName) || 'مدرّسك', S1 = first(f.studentName) || 'الطالب';
  const isTutor = role === 'tutor', other = isTutor ? student : tutor, O1 = isTutor ? S1 : T1, me = isTutor ? f.tutorName : f.studentName;
  const shortDay = f.day ? `${f.day} ${f.month}` : '', onDay = shortDay ? ` في ${shortDay}` : '';
  const when = f.date ? `${f.date}${f.time ? '، ' + f.time : ''}` : '', onWhen = when ? ` يوم ${when}` : '';
  const url = {
    campus: `${S}/studyhq.html`, student: `${S}/studyhq.html#/sessions`, tutor: `${S}/tutor-dashboard.html`,
    sessions: isTutor ? `${S}/tutor-dashboard.html?tab=sessions` : `${S}/studyhq.html#/sessions`, requests: `${S}/tutor-dashboard.html?tab=requests`,
    pay: `${S}/complete-payment.html?session=${sid}`, room: sid ? `${S}/classroom.html?session=${sid}` : '', rate: sid ? `${S}/rate-lesson.html?session=${sid}` : `${S}/studyhq.html#/sessions`,
    findCourse: `${S}/find-tutors.html${raw?.subject ? `?q=${q(raw.subject)}` : ''}`, refund: `${S}/legal.html#refund`, group: `${S}/group-sessions.html`, messages: `${S}/messages.html`,
  };
  const a = (u: string, s: string) => `<a href="${u}" style="color:${b.action};font-weight:600;">${s}</a>`;
  const POLICY = a(url.refund, 'اقرأ سياسة استرداد المبلغ');
  const CANCEL = `يمكنك الإلغاء مجانًا حتى 24 ساعة قبل موعد الجلسة، أو خلال 30 دقيقة من الدفع. لا يُسترد المبلغ عند الإلغاء بعد ذلك. وإذا ألغى المدرّس الجلسة أو غيّر موعدها، يمكنك دائمًا استرداد المبلغ كاملًا. ${POLICY}.`;
  const MOVE = 'يمكن تغيير موعد الجلسة مرتين كحد أقصى، إلى موعد خلال 30 يومًا وقبل ساعتين على الأقل، بموافقة الطرفين.';
  const lesson = (p: 'tutor' | 'student' = isTutor ? 'student' : 'tutor'): Lesson | null => (f.subject || f.date) ? {
    weekday: f.weekday, day: f.day, month: f.month, date: f.date, time: f.time, subject: f.subject || 'جلسة دراسية',
    person: p === 'tutor' ? f.tutorName : f.studentName, who: p === 'student' ? 'الطالب' : 'المدرّس', len: f.duration, group: f.kind === 'group' } : null;
  const join = url.room ? `عند موعد الجلسة، افتح ${a(url.room, 'غرفة الدرس')}. تُفتح الغرفة قبل 10 دقائق من البداية.` : 'عند موعد الجلسة، انضم من لوحة التحكم.';
  const base = { why: WHY_BOOKING, ref: f.ref ? `#${f.ref}` : undefined };
  const at2 = [d.date, d.time].filter(Boolean).join('، ');
  const caseNo = d.disputeId ? L(`#${String(d.disputeId).slice(0, 8).toUpperCase()}`) : '';

  switch (type) {
    // ───────── الحساب
    case 'signup_code': return { tone: 'info', subject: `${d.code} هو رمزك في UniSkilled`, preview: 'أدخله في الصفحة التي تركتها مفتوحة. الرمز صالح لمدة ساعة واحدة.', status: 'تأكيد البريد الإلكتروني', title: 'مرحبًا بك، إليك رمزك',
      body: ['أدخل هذا الرمز في الصفحة التي تركتها مفتوحة. الرمز صالح لمدة ساعة واحدة.'], code: d.code, cta: { label: 'المتابعة على هذا الجهاز', url: d.link },
      fine: ['لم تسجّل في UniSkilled؟ تجاهل هذه الرسالة ولن يُفعَّل أي حساب. لن نطلب منك هذا الرمز أبدًا عبر الهاتف أو المحادثة أو البريد الإلكتروني.'], why: WHY_ACCOUNT };
    case 'signin_code': return { tone: 'info', subject: `${d.code} هو رمز تسجيل الدخول إلى UniSkilled`, preview: 'أدخله في الصفحة التي تركتها مفتوحة. الرمز صالح لمدة ساعة واحدة.', status: 'تسجيل الدخول', title: 'رمز تسجيل الدخول',
      body: ['أدخل هذا الرمز في الصفحة التي تركتها مفتوحة. الرمز صالح لمدة ساعة واحدة.'], code: d.code, cta: { label: 'تسجيل الدخول على هذا الجهاز', url: d.link },
      fine: ['لم تطلب هذا الرمز؟ تجاهل هذه الرسالة. لا يستطيع أحد تسجيل الدخول من دون الرمز، لذا يُرجى عدم مشاركته مع أي شخص.'], why: WHY_ACCOUNT };
    case 'reset_password': return { tone: 'info', subject: 'إعادة تعيين كلمة المرور على UniSkilled', preview: 'الرابط صالح لمدة ساعة واحدة. تبقى كلمة مرورك الحالية سارية إلى أن تغيّرها.', status: 'أمان الحساب', title: 'اختر كلمة مرور جديدة',
      body: ['تلقّينا طلبًا لإعادة تعيين كلمة المرور لحسابك على UniSkilled. إذا كنت أنت من طلب ذلك، فاختر كلمة مرور جديدة من هنا. الرابط صالح لمدة ساعة واحدة.'], cta: { label: 'اختيار كلمة مرور جديدة', url: d.link },
      note: { title: 'لم تطلب ذلك؟', text: 'يمكنك تجاهل هذه الرسالة. تبقى كلمة مرورك كما هي، ولم يدخل أحد إلى حسابك.', tone: 'plain' }, why: WHY_ACCOUNT };
    case 'password_changed': return { tone: 'plain', subject: 'تم تغيير كلمة المرور على UniSkilled', preview: 'إذا كنت أنت من غيّرها، فلا يلزمك أي إجراء.', status: 'أمان الحساب', title: 'تم تغيير كلمة المرور', hello: hi(d.name), body: ['إذا كنت أنت من غيّرها، فلا يلزمك أي إجراء.'], facts: [['الوقت', d.when]],
      note: { title: 'لم تغيّرها أنت؟', text: 'أعد تعيين كلمة المرور الآن، ثم رد على هذه الرسالة لنتحقق من حسابك.', tone: 'stop' }, cta: { label: 'إعادة تعيين كلمة المرور', url: `${S}/signin.html` }, why: WHY_ACCOUNT };
    case 'university_code': return { tone: 'info', subject: `${d.code} هو رمز التحقق من بريدك الجامعي`, preview: 'أكّد عنوانك الجامعي. الرمز صالح لمدة 15 دقيقة.', status: 'التحقق الجامعي', title: 'أكّد بريدك الجامعي', hello: hi(d.tutorName),
      body: [`أدخل هذا الرمز في لوحة تحكم المدرّس لتأكيد عنوانك${d.university ? ` في <strong>${d.university}</strong>` : ' الجامعي'}. الرمز صالح لمدة 15 دقيقة.`], code: d.code,
      steps: ['تظهر شارة التوثيق واسم جامعتك على ملفك العام.', 'يبقى عنوانك الجامعي خاصًا، ولا يراه الطلاب أبدًا.'], stepsTitle: 'بعد التأكيد',
      fine: ['لم تطلب هذا الرمز؟ تجاهل هذه الرسالة ولن يتغير شيء.'], why: 'تصلك هذه الرسالة لأن شخصًا أدخل هذا العنوان لتوثيق حساب مدرّس على UniSkilled.' };

    // ───────── الترحيب
    case 'welcome_student': return { tone: 'info', subject: `مرحبًا بك في UniSkilled${first(d.name) ? '،\u200F ' + first(d.name) : ''}`, preview: 'أضف مادتك الأولى، وسيرتّب Study Campus الباقي حولها.', status: b.welcomeLine || 'أهلًا بك', title: `حرمك الدراسي جاهز${first(d.name) ? '، ' + first(d.name) : ''}`,
      body: [`يجمع Study Campus موادك ومواعيدك ومكتبتك ومراجعتك في مكان واحد${d.university ? ` لدراستك في <strong>${d.university}</strong>` : ''}. وهو مجاني.`, 'ابدأ بمادة واحدة. أضف موعد امتحانها، وسترى ما عليك إنجازه هذا الأسبوع.'], cta: { label: 'إضافة مادتي الأولى', url: url.campus },
      features: [
        { file: 'f-courses', alt: 'موادي في Study Campus على شكل كواكب حول الشمس', title: 'موادي', text: 'كل مادة مع مواعيدها وامتحانها، لتعرف بماذا تبدأ.' },
        { file: 'f-library', alt: 'مكتبة Study Campus، وتظهر فيها القراءات ككتب على رف', title: 'مكتبتك', text: 'قراءاتك وملاحظاتك على رف واحد. واختبر نفسك في موادك الخاصة.' },
        { file: 'f-lesson', alt: 'طالبة في جلسة عبر الإنترنت على حاسوبها', title: 'جلسات عبر الإنترنت', text: 'هل تواجه صعوبة في مادة؟ اطلب المساعدة من مدرّس درسها. لا تدفع إلا بعد أن يقبل طلبك.' }],
      stepsTitle: 'ماذا ستجد في الداخل', fine: ['واجهة Study Campus متاحة حاليًا باللغة الإنجليزية.'], why: 'تصلك هذه الرسالة لأنك أنشأت حسابًا على UniSkilled.' };
    case 'welcome_tutor': { const todo = [d.hasCourses ? '' : 'أضف المواد التي اجتزتها، مع اسم جامعتك.', d.hasHours ? '' : 'حدّد ساعات التدريس الأسبوعية، لتصلك فقط الطلبات التي يمكنك قبولها.', d.verified ? '' : 'أكّد بريدك الجامعي للحصول على شارة التوثيق.', d.hasPhoto ? '' : 'أضف صورة ونبذة قصيرة عنك.'].filter(Boolean);
      return { tone: 'info', subject: `مرحبًا بك في UniSkilled${first(d.name) ? '،\u200F ' + first(d.name) : ''}`, preview: todo.length ? 'خطوات بسيطة تساعد أول طالب في العثور عليك.' : 'ملفك مكتمل، ويمكن للطلاب العثور عليك الآن.', status: 'أهلًا بك مدرّسًا', title: `يسعدنا انضمامك${first(d.name) ? '، ' + first(d.name) : ''}`, body: ['يبحث الطلاب عمّن اجتاز المادة نفسها التي يدرسونها، وهذا أنت.', todo.length ? 'بضع خطوات بسيطة تساعدهم في العثور عليك والثقة بك.' : 'ملفك مكتمل، ولا يلزمك أي إعداد إضافي.'],
        steps: todo, stepsTitle: 'قبل أول طالب', cta: todo.length ? { label: 'إكمال ملفي', url: d.hasCourses && !d.hasHours ? `${S}/manage-availability.html` : `${S}/tutor-profile.html` } : { label: 'عرض ملفي', url: `${S}/tutor-profile.html` },
        fine: ['أنت من يحدّد سعرك، وتحتفظ بنسبة 80% من كل جلسة فردية. ولا نطلب بيانات تحويل الأرباح إلا بعد أول حجز.'], why: 'تصلك هذه الرسالة لأنك أنشأت حساب مدرّس على UniSkilled.' }; }

    // ───────── الحجز: الطالب
    case 'booking_request_sent': return { ...base, tone: 'info', subject: `أُرسل طلبك إلى ${tutor}: ${mine}${onDay}`, preview: `لم يُخصم منك أي مبلغ. أمام ${T1} ما يصل إلى 48 ساعة للرد.`, status: 'أُرسل الطلب', title: `وصل طلبك إلى ${tutor}`, hello: hi(f.studentName),
      body: ['سنرسل إليك رسالة فور رد المدرّس. لم يُخصم منك أي مبلغ، ولا تدفع إلا إذا قُبل طلبك.'], lesson: lesson('tutor'), ledger: f.amount ? { title: 'السعر', rows: [['امتحانك', f.examDate]], total: ['السعر إذا قُبل الطلب', f.amount] } : undefined, cta: { label: 'عرض طلبي', url: url.student },
      steps: [`أمام ${T1} ما يصل إلى 48 ساعة للقبول أو الرفض.`, 'إذا قُبل الطلب، يصلك رابط للدفع ومهلة تصل إلى 24 ساعة. وتنتهي المهلة دائمًا قبل ساعة من موعد الجلسة.', 'بعد الدفع، تصبح الجلسة مؤكدة.'], fine: [CANCEL] };
    case 'awaiting_payment': return { ...base, tone: 'wait', subject: `قَبِل ${tutor} طلبك. ادفع لتأكيد ${mine}`, preview: `${f.amount ? `المبلغ ${f.amount}` : 'الدفع مطلوب'}${f.due ? ` قبل ${f.due}` : ' قريبًا'}. لا تُؤكَّد الجلسة قبل الدفع.`, status: 'قُبل الطلب، بانتظار الدفع', title: `قَبِل ${tutor} طلبك. ادفع لتأكيد الجلسة`, hello: hi(f.studentName),
      body: [`نحتفظ لك بالموعد${f.due ? ` حتى <strong>${f.due}</strong>` : ' لفترة قصيرة'}. بعد ذلك يُلغى الحجز ولن يُخصم منك أي مبلغ.`], lesson: lesson('tutor'), ledger: f.amount ? { title: 'المطلوب دفعه', rows: [], total: ['المطلوب دفعه', f.amount] } : undefined,
      cta: { label: f.amount ? `ادفع ${f.amount}` : 'ادفع الآن', url: url.pay }, fine: ['الدفع بالبطاقة عبر Stripe، ولا يطّلع UniSkilled على رقم بطاقتك أبدًا.', CANCEL] };
    case 'payment_reminder': return { ...base, tone: 'wait', subject: `${f.dueLeft ? `تبقّى ${f.dueLeft}` : 'تبقّى وقت قصير'} لدفع ${mine} مع ${tutor}`, preview: 'لا يزال الموعد محفوظًا لك. إذا لم تدفع، فلن يُخصم منك أي مبلغ.', status: 'بانتظار الدفع', title: f.dueLeft ? `تبقّى لديك ${f.dueLeft} للدفع` : 'لم تُدفع جلستك بعد', hello: hi(f.studentName),
      body: [`جلستك مع ${tutor} محفوظة${f.due ? ` حتى <strong>${f.due}</strong>` : ' لفترة قصيرة'}. إذا لم تُدفع قبل ذلك، يُتاح الموعد لطلاب آخرين، ولن يُخصم منك أي مبلغ.`], lesson: lesson('tutor'), cta: { label: f.amount ? `ادفع ${f.amount}` : 'ادفع الآن', url: url.pay }, link: { label: 'إلغاء هذا الحجز', url: url.student } };
    case 'booking_confirmed': { const mixed = f.credit && f.listPrice, n = first(f.studentName); return { ...base, tone: 'good', subject: `حجز مؤكد: ${mine} مع ${tutor}${onDay}`, preview: `${f.amount ? `استلمنا ${f.amount}. ` : ''}تُفتح غرفة الدرس قبل 10 دقائق من البداية.`, status: 'مدفوع ومؤكد', title: `${n ? n + '، ' : ''}${f.date ? `حجزك مؤكد في ${shortDay}` : 'حجزك مؤكد'}`,
      body: [`تم حجز ${f.kind === 'group' ? 'الجلسة الجماعية' : 'جلستك'} مع <strong>${tutor}</strong> ودفع ثمنها.`], lesson: lesson('tutor'), cta: { label: 'عرض جلستي', url: url.student }, cal: c.cal,
      steps: [join, 'حدثت مشكلة بعد الجلسة؟ أبلغ عنها خلال 48 ساعة، وسنُبقي الدفعة محفوظة إلى أن ننظر في الأمر.'], stepsTitle: 'قبل الجلسة وبعدها',
      ledger: f.amount ? { title: 'الإيصال', rows: mixed ? [['سعر الجلسة', f.listPrice], ['رصيد الحساب', L(`−${f.credit}`)]] : [], total: ['المدفوع بالبطاقة', f.amount] } : undefined,
      fine: [f.kind === 'group' ? `تنعقد الجلسة الجماعية بوجود طالبين على الأقل دفعا ثمنها. إذا لم يكتمل العدد قبل 12 ساعة من البداية، نلغيها ونعيد إليك المبلغ كاملًا. ${POLICY}.` : CANCEL, f.kind === 'group' ? '' : MOVE] }; }
    case 'booking_declined': return { ...base, tone: 'plain', subject: `يتعذّر على ${tutor} تقديم ${mine}${onDay}`, preview: 'لم يُخصم منك أي مبلغ. إليك كيف تجد موعدًا أو مدرّسًا آخر.', status: 'رُفض الطلب', title: `يتعذّر على ${tutor} قبول هذه الجلسة`, hello: hi(f.studentName),
      body: [`لم يُقبل طلبك لحجز ${of}${onWhen}. لم يُخصم منك أي مبلغ.`, 'ربما لم يكن الموعد مناسبًا. يمكنك اقتراح موعد آخر، أو البحث عن مدرّس آخر للمادة.'], cta: { label: 'البحث عن مدرّس آخر', url: url.findCourse }, link: sid ? { label: `مراسلة ${T1} بشأن موعد آخر`, url: url.messages } : undefined };
    case 'payment_expired': return { ...base, tone: 'plain', subject: `أُلغي الحجز: ${mine} مع ${tutor}`, preview: 'انتهت مهلة الدفع. لم يُخصم منك أي مبلغ.', status: 'أُلغي الحجز', title: 'انتهت مهلة الدفع', hello: hi(f.studentName),
      body: [`ألغينا حجز ${of} مع ${tutor}${onWhen}. لم يُخصم منك أي مبلغ.`, `هل ما زلت ترغب في الجلسة؟ أرسل طلبًا جديدًا، ويمكن لـ${T1} قبوله إذا كان الموعد متاحًا.`], cta: { label: 'الحجز من جديد', url: f.kind === 'group' ? url.group : url.findCourse } };
    case 'request_expired_student': return { ...base, tone: 'plain', subject: `لم يصل رد من ${tutor} بشأن ${mine}`, preview: 'ألغينا طلبك. لم يُخصم منك أي مبلغ.', status: 'أُلغي الطلب', title: `لم يصل رد من ${tutor} في الوقت المحدد`, hello: hi(f.studentName),
      body: ['نعتذر عن الانتظار. ألغينا طلبك لتتمكن من الحجز مع مدرّس آخر. لم يُخصم منك أي مبلغ.'], lesson: lesson('tutor'), lessonTitle: 'الجلسة التي طلبتها', cta: { label: f.subject ? `البحث عن مدرّس لمادة ${f.subject}` : 'البحث عن مدرّس', url: url.findCourse } };
    case 'rate_lesson': { const star = (n: number) => `<a href="${url.rate}${url.rate.includes('?') ? '&amp;' : '?'}stars=${n}" aria-label="${n} من 5" style="display:inline-block;padding:8px 0;padding-left:9px;font-size:46px;line-height:1;color:#d98a00;text-decoration:none;">&#9733;</a>`; return { ...base, tone: 'info', subject: `كيف كانت ${mine} مع ${tutor}؟`, preview: 'اضغط على نجمة. يستغرق ذلك نحو 20 ثانية.', status: 'جلستك الأخيرة', title: `كيف كانت جلستك مع ${T1}؟`, hello: hi(f.studentName),
      body: ['اضغط على نجمة لتقييم الجلسة. يساعد تقييمك الطالب القادم في مادتك على الاختيار، ويمكنك إضافة تعليق لا يراه سوى UniSkilled.'], html: `<p style="margin:0 0 2px;">${[1, 2, 3, 4, 5].map(star).join('')}</p><p class="soft" style="margin:0 0 24px;font-size:14px;color:#4a5672;">1 ضعيف، 5 ممتاز</p>`,
      cta: { label: 'تقييم الجلسة', url: url.rate }, note: { title: 'هل حدثت مشكلة؟', text: `أبلغ عنها من ${a(url.student, 'لوحة التحكم')} خلال 48 ساعة من الجلسة، قبل تحويل المبلغ إلى المدرّس.`, tone: 'plain' } }; }
    case 'payment_under_review': if (raw?.reason === 'already_paid') return { ...base, tone: 'wait', subject: `دفعت مرتين مقابل ${mine}`, preview: 'لا تغيير على جلستك، وسنعيد إليك الدفعة الثانية.', status: 'استلمنا دفعة ثانية', title: 'دفعت مرتين، وسنعيد إليك إحداهما', hello: hi(f.studentName), body: [`استلمنا دفعة ثانية${f.amount ? ` بقيمة <strong>${f.amount}</strong>` : ''} مقابل جلسة سبق أن دفعت ثمنها. لا يتغير شيء بخصوص جلستك مع ${tutor}.`], lesson: lesson('tutor'), note: { title: 'سيُعاد إليك المبلغ الزائد', text: `يعيده فريقنا يدويًا، ولا يلزمك أي إجراء. ${REFUND_DAYS}` }, cta: { label: 'عرض جلستي', url: url.student } };
      return { ...base, tone: 'wait', subject: `وصلت دفعتك مقابل ${mine} متأخرة`, preview: 'لم تُحجز الجلسة، وسنعيد إليك المبلغ.', status: 'الدفعة قيد المراجعة', title: 'وصلت دفعتك بعد إلغاء الحجز', hello: hi(f.studentName), body: [`وصلتنا دفعتك${f.amount ? ` بقيمة <strong>${f.amount}</strong>` : ''} بعد إلغاء الحجز، لذا فإن الجلسة <strong>غير مؤكدة</strong>. نأسف لذلك.`], note: { title: 'سيُعاد إليك المبلغ', text: `يعيده فريقنا يدويًا، ولا يلزمك أي إجراء. ${REFUND_DAYS}` }, cta: { label: 'إرسال طلب جديد', url: url.findCourse } };

    // ───────── الحجز: المدرّس
    case 'booking_request': return { ...base, tone: 'info', subject: `طلب جديد من ${student}: ${of}${onDay}`, preview: `${f.amount ? f.amount + '. ' : ''}${f.date ? `${f.date}، ${f.time}. ` : ''}يمكنك القبول أو الرفض بنقرة واحدة.`, status: 'طلب حجز جديد', title: `يرغب ${student} في حجز جلسة معك`, hello: hi(f.tutorName),
      body: d.notes ? [`رسالة من ${S1}: ${quote(d.notes)}`] : ['راجع الموعد، ثم اقبل الطلب أو ارفضه.'], lesson: lesson('student'), ledger: f.amount ? { title: 'السعر', rows: [[`امتحان ${S1}`, f.examDate]], total: ['سعر الجلسة', f.amount] } : undefined, cta: { label: 'القبول أو الرفض', url: url.requests },
      steps: [`لم يُدفع أي مبلغ بعد. إذا قبلت، يصل إلى ${S1} رابط للدفع ومهلة تصل إلى 24 ساعة.`, 'نرسل إليك رسالة بعد إتمام الدفع، وعندها فقط تصبح الجلسة مؤكدة.'], fine: ['يُلغى الطلب الذي لا يُرد عليه بعد 48 ساعة، أو قبل ذلك إذا كان موعد الجلسة قريبًا.'] };
    case 'booking_accepted_tutor': return { ...base, tone: 'info', subject: `قبلت ${of} مع ${student}، بانتظار الدفع`, preview: 'سنرسل إليك رسالة بعد إتمام الدفع. يُرجى إبقاء الموعد متاحًا حتى ذلك الحين.', status: 'مقبولة، وغير مؤكدة بعد', title: `بانتظار الدفع من ${S1}`, hello: hi(f.tutorName),
      body: [`أرسلنا إلى ${S1} رابطًا للدفع${f.due ? `، وتنتهي مهلته <strong>${f.due}</strong>` : ''}. يُرجى إبقاء الموعد متاحًا إلى أن نراسلك. وإذا لم يتم الدفع، نلغي الحجز ونُعلمك بذلك.`], lesson: lesson('student'), cta: { label: 'عرض جلساتي', url: `${S}/tutor-dashboard.html?tab=sessions` }, fine: [HOLD] };
    case 'payment_received': return { ...base, tone: 'good', subject: `جلسة مؤكدة: دفع ${student} ثمن ${of}${onDay}`, preview: `${f.date ? `${f.date}، ${f.time}. ` : ''}الجلسة مؤكدة.`, status: 'مدفوعة ومؤكدة', title: `تم الدفع. موعدك مع ${S1}${onDay || ' قريب'}`, hello: hi(f.tutorName),
      body: [`${f.kind === 'group' ? 'جلستك الجماعية' : 'جلستك'} مع <strong>${student}</strong> مؤكدة.${f.examDate ? ` موعد امتحان ${S1}: ${f.examDate}.` : ''}`], lesson: lesson('student'), cta: { label: 'عرض الجلسة', url: `${S}/tutor-dashboard.html?tab=sessions` }, cal: c.cal, steps: [join, HOLD], stepsTitle: 'معلومات مفيدة',
      fine: ['إذا طرأ أمر ما، فاطلب تغيير الموعد أو ألغِ الجلسة من لوحة التحكم في أقرب وقت ممكن. وإذا ألغيت، يُعاد المبلغ كاملًا إلى الطالب.'] };
    case 'payment_expired_tutor': return { ...base, tone: 'plain', subject: `أُلغي الحجز: لم يُدفع ثمن ${of} مع ${student}`, preview: 'أصبح الموعد متاحًا من جديد في تقويمك.', status: 'أُلغي الحجز', title: 'أصبح موعدك متاحًا من جديد', hello: hi(f.tutorName),
      body: [`لم يتم الدفع قبل انتهاء المهلة، لذا ألغينا ${of} مع ${student}${onWhen}. يمكن لطلاب آخرين الآن حجز هذا الموعد، ولا يلزمك أي إجراء.`], cta: { label: 'فتح لوحة التحكم', url: url.tutor } };
    case 'request_nudge_tutor': return { ...base, tone: 'wait', subject: `لا يزال ${student} بانتظار ردّك`, preview: `${of}${onDay}. ${d.releaseAt ? `يُرجى الرد قبل ${d.releaseAt}.` : 'يُرجى القبول أو الرفض.'}`, status: 'بانتظار ردّك', title: `هل يمكنك تدريس ${S1}${onDay}؟`, hello: hi(f.tutorName),
      body: [`طلب ${student} حجز ${of} معك. يُرجى الرد${d.releaseAt ? ` قبل <strong>${d.releaseAt}</strong>` : ' قريبًا'}. بعد ذلك نلغي الطلب ونقترح البحث عن مدرّس آخر.`], lesson: lesson('student'), ledger: f.amount ? { title: 'السعر', rows: [], total: ['سعر الجلسة', f.amount] } : undefined, cta: { label: 'القبول أو الرفض', url: url.requests },
      fine: ['لا بأس في الرفض. فالرد السريع يتيح للطالب الحجز مع مدرّس آخر في الوقت المناسب. ويمكنك أيضًا حجب الأوقات التي لا تناسبك من إعدادات التوفّر.'] };
    case 'request_expired_tutor': return { ...base, tone: 'plain', subject: `أُلغي طلب ${student} لحجز ${of}`, preview: 'لم يصل رد في الوقت المحدد، وقد أبلغنا الطالب.', status: 'أُلغي الطلب', title: `انتهت مهلة طلب ${S1}`, hello: hi(f.tutorName),
      body: [`ألغينا طلب ${student} لحجز ${of}${onWhen} لأنه لم يصلنا رد في الوقت المحدد، واقترحنا البحث عن مدرّس آخر.`, 'إذا كانت هذه الأوقات لا تناسبك، فحدّث أوقات توفّرك لتصلك فقط الطلبات التي يمكنك قبولها.'], cta: { label: 'تحديث أوقات التوفّر', url: `${S}/manage-availability.html` } };
    case 'payout_sent': return { ...base, tone: 'good', subject: `${L(d.payoutAmount)} في الطريق إليك`, preview: `أرباحك عن ${of}. تستغرق البنوك عادةً من 1 إلى 3 أيام عمل.`, status: 'تم تحويل الأرباح', title: `حوّلنا إليك ${L(d.payoutAmount)}`, hello: hi(f.tutorName || d.tutorName),
      body: ['انتهت فترة الانتظار البالغة 48 ساعة دون الإبلاغ عن أي مشكلة، وأرباحك الآن في الطريق إليك. تستغرق البنوك عادةً من 1 إلى 3 أيام عمل.'], ledger: { title: 'تحويل الأرباح', rows: [['المادة', f.subject], ['الطالب', f.studentName], ['تاريخ الجلسة', f.date]], total: ['المبلغ المحوّل', L(d.payoutAmount)] },
      cta: { label: 'عرض أرباحي', url: `${S}/tutor-dashboard.html?tab=earnings` }, fine: ['يمكنك متابعة التحويل في حسابك على Stripe Express.'], why: 'تصلك هذه الرسالة لأن UniSkilled حوّل إليك أرباحك.' };

    // ───────── التذكير والتغييرات
    case 'session_reminder': { const soon = raw?.window === '1h', at = String(f.time || '').split('،')[0].split(/\s–\s/)[0].replace(/\u200E/g, ''); return { ...base, tone: 'info', subject: soon ? `بعد ساعة: ${of} مع ${other}` : `${at ? `${f.weekday ? f.weekday + ' ' : ''}الساعة ${at}` : 'قريبًا'}: ${of} مع ${other}`, preview: soon ? 'تُفتح غرفة الدرس قبل 10 دقائق من البداية.' : isTutor ? 'راجع ملاحظات الحجز وجهّز موادك.' : 'جهّز أسئلتك، وتأكد من عمل الكاميرا والميكروفون.',
      status: soon ? 'تبدأ قريبًا' : 'تذكير بالجلسة', title: soon ? `تبدأ جلستك مع ${O1} بعد نحو ساعة` : `اقترب موعد جلستك مع ${O1}`, hello: hi(me),
      body: [soon ? 'انضم من حاسوب أو هاتف مزوّد بكاميرا وميكروفون واتصال مستقر.' : isTutor ? `راجع ملاحظات الحجز وجهّز موادك.${f.examDate ? ` موعد امتحان ${S1}: <strong>${f.examDate}</strong>.` : ''}` : `اكتب أهم نقطتين أو ثلاث ترغب في تناولها، ليبدأ بها ${T1}.${f.examDate ? ` موعد امتحانك: <strong>${f.examDate}</strong>.` : ''}`],
      lesson: lesson(), cta: soon && url.room ? { label: 'فتح غرفة الدرس', url: url.room } : { label: 'عرض جلستي', url: url.sessions }, cal: soon ? null : c.cal, steps: soon ? [] : [join], stepsTitle: 'قبل الجلسة',
      fine: isTutor ? [soon ? 'هل ستتأخر؟ راسل الطالب الآن ليعلم بذلك.' : HOLD] : [soon ? `يتعذّر عليك الدخول؟ رد على هذه الرسالة. وإذا لم يحضر ${T1}، فأبلغ عن ذلك خلال 48 ساعة لاسترداد المبلغ كاملًا.` : `هل تحتاج إلى تغيير شيء؟ يمكنك أن تطلب من ${T1} تغيير الموعد. عادةً ما تكون فترة الإلغاء المجاني قد انتهت الآن، لذا راجع ${a(url.refund, 'سياسة استرداد المبلغ')} قبل الإلغاء.`] }; }
    case 'session_cancelled': { const by = d.cancelledBy === 'tutor' ? 'tutor' : 'student', me1 = role === by, who = by === 'tutor' ? tutor : student, unpaid = !!raw?.unpaid, ref = !!raw?.refunded;
      const money = isTutor ? (unpaid ? ['لم يُدفع أي مبلغ', 'لم يكن الحجز مدفوعًا بعد، لذا لا توجد أرباح لتحويلها.'] : ref ? ['لا توجد أرباح عن هذه الجلسة', 'أُعيد المبلغ كاملًا إلى الطالب.'] : ['ستحصل على أرباحك', 'ألغى الطالب الجلسة بعد انتهاء فترة الإلغاء المجاني، لذا تُحوَّل أرباحك بعد فترة الانتظار المعتادة البالغة 48 ساعة.'])
        : (unpaid ? ['لم يُخصم منك أي مبلغ', 'لم يكن الحجز مدفوعًا بعد.'] : ref ? [`${f.amount || 'المبلغ'} في الطريق إليك`, `أعدنا المبلغ كاملًا إلى بطاقتك. ${REFUND_DAYS} وعاد إلى حسابك أي رصيد استخدمته.`] : ['لا يُسترد المبلغ', `أُلغيت الجلسة بعد انتهاء فترة الإلغاء المجاني. ${POLICY}، أو رد على هذه الرسالة إذا كنت ترى أن هناك خطأ.`]);
      return { ...base, tone: ref || unpaid || isTutor ? 'plain' : 'stop', subject: `أُلغيت ${of}${onDay}${!isTutor && !unpaid ? (ref ? '، وأُعيد المبلغ كاملًا' : '، دون استرداد المبلغ') : ''}`, preview: `${money[0]}. ${me1 ? 'أنت من ألغى هذه الجلسة.' : `تم الإلغاء من جهة ${who}.`}`, status: 'أُلغيت الجلسة', title: me1 ? 'ألغيت جلستك' : `ألغى ${who} جلستك`, hello: hi(me),
        body: [`${me1 ? '' : 'نأسف لذلك. '}لن تنعقد ${of} مع ${other}${when ? ` التي كانت مقررة يوم ${when}` : ''}.`, ...(d.reason ? [`السبب المذكور: ${quote(d.reason)}`] : [])], note: { title: money[0], text: money[1] }, cta: isTutor ? { label: 'فتح لوحة التحكم', url: url.tutor } : { label: 'البحث عن مدرّس آخر', url: url.findCourse } }; }
    case 'reschedule_requested': return { ...base, tone: 'wait', subject: `طلب ${d.requesterName || other} نقل ${of} إلى ${d.date || 'موعد جديد'}`, preview: `${at2 ? at2 + '. ' : ''}لن يتغير شيء ما لم توافق.`, status: 'اقتُرح موعد جديد', title: d.date ? `هل يناسبك ${d.date}؟` : 'هل يناسبك موعد آخر؟', hello: hi(d.recipientName || me),
      body: [`يرغب ${d.requesterName || other} في تغيير موعد ${of}. لن يتغير شيء ما لم توافق.`], facts: [['الموعد المقترح', at2], ['الموعد الحالي', when], ['المادة', f.subject]], cta: { label: 'القبول أو الرفض', url: isTutor ? url.tutor : url.student }, fine: [!isTutor && raw?.requesterRole === 'tutor' ? 'المدرّس هو من طلب هذا التغيير، لذا يمكنك أيضًا الإلغاء واسترداد المبلغ كاملًا إذا لم يناسبك الموعد.' : '', MOVE] };
    case 'reschedule_request_sent': return { ...base, tone: 'info', subject: `أُرسل طلبك: موعد جديد لـ${of}`, preview: `لن يتغير شيء قبل موافقة ${d.recipientName || other}.`, status: 'بانتظار الرد', title: `أرسلنا طلبك إلى ${first(d.recipientName) || O1}`, hello: hi(d.requesterName || me),
      body: ['تبقى جلستك في موعدها الحالي إلى أن يُقبل الموعد الجديد. وسنرسل إليك الرد فور وصوله.'], facts: [['الموعد المقترح', at2], ['الموعد الحالي', when], ['المادة', f.subject]], note: raw?.isLate ? { title: 'يؤثر هذا الطلب في استرداد المبلغ', text: 'طلبت التغيير قبل أقل من 24 ساعة من الجلسة، لذا لن يُسترد المبلغ إذا ألغيتها لاحقًا.', tone: 'wait' } : undefined, cta: { label: 'عرض الطلب أو سحبه', url: url.sessions }, fine: [MOVE] };
    case 'reschedule_declined': return { ...base, tone: 'plain', subject: `دون تغيير: تبقى ${of}${onDay || ' في موعدها'}`, preview: `لا يناسب الموعد الجديد ${d.responderName || other}.`, status: 'لم يتغير الموعد', title: 'تبقى جلستك في موعدها', hello: hi(d.recipientName || me),
      body: [`لا يناسب ${at2 || 'الموعد الجديد'} ${d.responderName || other}. وإذا كان الموعد الحالي لا يناسبك أيضًا، فأرسل رسالة للاتفاق على موعد آخر.`], lesson: lesson(), cta: { label: 'عرض جلستي', url: url.sessions }, link: { label: 'إرسال رسالة', url: url.messages } };
    case 'session_rescheduled': { const unpaid = !!raw?.unpaid; return { ...base, tone: 'good', subject: `موعد جديد: ${of}${shortDay ? `، ${f.weekday ? f.weekday + ' ' : ''}${shortDay}` : ''}`, preview: `وافق الطرفان. ${f.time ? 'الوقت الجديد: ' + f.time + '.' : ''}`, status: 'تغيّر الموعد', title: 'لجلستك موعد جديد', hello: hi(me),
      body: [`وافق الطرفان على الموعد الجديد.${d.prevWhen ? ` وأُلغي الموعد السابق: ${d.prevWhen}.` : ''}`], lesson: lesson(), note: unpaid ? (isTutor ? { title: 'لم تُدفع بعد', text: 'سنرسل إليك رسالة بعد إتمام الدفع، وعندها فقط تصبح الجلسة مؤكدة.', tone: 'wait' } : { title: 'لا يزال الدفع مطلوبًا', text: `ادفع${f.due ? ` قبل <strong>${f.due}</strong>` : ''} لتأكيد الجلسة.`, tone: 'wait' }) : undefined,
      cta: unpaid && !isTutor ? { label: f.amount ? `ادفع ${f.amount}` : 'ادفع الآن', url: url.pay } : { label: 'عرض جلستي', url: url.sessions }, fine: [unpaid ? '' : isTutor ? 'تنتقل دفعة الطالب إلى الموعد الجديد.' : 'تنتقل دفعتك إلى الموعد الجديد، ولا يلزمك دفع أي مبلغ إضافي.', 'إذا حفظت الموعد السابق في تقويمك، فيُرجى حذفه.'] }; }

    // ───────── الجلسات الجماعية
    case 'group_session_cancelled': return { ...base, tone: raw?.refunded ? 'plain' : 'wait', subject: `أُلغيت الجلسة الجماعية${f.subject ? ` في ${f.subject}` : ''}${raw?.refunded ? '، وأُعيد المبلغ كاملًا' : ''}`, preview: raw?.refunded ? 'لم يكتمل عدد الطلاب. أعدنا إليك المبلغ كاملًا.' : 'لم يكتمل عدد الطلاب. نعمل على إعادة المبلغ إليك.', status: 'أُلغيت الجلسة الجماعية', title: 'لن تنعقد جلستك الجماعية', hello: hi(f.studentName),
      body: [`كانت الجلسة الجماعية مع ${tutor}${onWhen} تتطلب طالبين على الأقل دفعا ثمنها، ولم يكتمل العدد. نأسف لذلك.`], note: raw?.refunded ? { title: 'أُعيد إليك المبلغ كاملًا', text: REFUND_DAYS } : { title: 'يتطلب استرداد المبلغ خطوة يدوية', text: 'لم يكتمل الاسترداد تلقائيًا، لذا يعيد فريقنا المبلغ يدويًا. ولا يلزمك أي إجراء.' }, cta: { label: 'عرض جلسات جماعية أخرى', url: url.group } };
    case 'group_session_cancelled_tutor': return { ...base, tone: 'plain', subject: `أُلغيت جلستك الجماعية${f.subject ? ` في ${f.subject}` : ''}`, preview: 'دفع أقل من طالبين قبل 12 ساعة من البداية.', status: 'أُلغيت الجلسة الجماعية', title: 'لن تنعقد جلستك الجماعية', hello: hi(f.tutorName),
      body: [`دفع أقل من طالبين ثمن الجلسة الجماعية${f.subject ? ` في ${f.subject}` : ''}${onWhen} قبل 12 ساعة من بدايتها، لذا ألغيناها. نعيد المبلغ إلى كل من دفع، وأصبح موعدك متاحًا من جديد.`], cta: { label: 'إنشاء جلسة جماعية أخرى', url: `${S}/tutor-dashboard.html?tab=groupSessions` } };

    // ───────── البلاغات
    case 'dispute_opened': return { ...base, tone: 'wait', subject: `أبلغ ${d.openerName || other} عن مشكلة في ${of}`, preview: 'نراجع البلاغ، ويمكنك الرد لتوضيح وجهة نظرك.', status: 'بلاغ قيد المراجعة', title: 'أُبلغ عن مشكلة في جلستك', hello: hi(me),
      body: [`أبلغ ${d.openerName || other} عن مشكلة في ${of}. سيستمع أحد أفراد فريقنا إلى الطرفين قبل اتخاذ أي قرار.`], lesson: lesson(), note: { title: 'الدفعة محفوظة', text: 'لن يُحوَّل أي مبلغ أو يُسترد إلى أن تنتهي المراجعة، وعادةً ما يستغرق ذلك بضعة أيام عمل.' },
      steps: ['رد على هذه الرسالة موضحًا ما حدث من وجهة نظرك. تفيدنا لقطات الشاشة والرسائل.', 'نراجع الجلسة وما ذكره الطرفان.', 'نرسل القرار إليكما عبر البريد الإلكتروني.'], cta: { label: 'فتح لوحة التحكم', url: isTutor ? url.tutor : url.student } };
    case 'dispute_submitted': return { ...base, tone: 'info', subject: `استلمنا بلاغك بشأن ${of}${caseNo ? ` (بلاغ رقم ${caseNo})` : ''}`, preview: 'الدفعة محفوظة إلى أن ننظر في الأمر.', status: 'استلمنا البلاغ', title: 'ننظر في الأمر', hello: hi(me),
      body: ['شكرًا لإبلاغنا. سيراجع أحد أفراد فريقنا البلاغ ويراسلك، عادةً خلال بضعة أيام عمل.', ...(d.reason ? [`كتبت: ${quote(d.reason)}`] : [])], facts: [['رقم البلاغ', caseNo], ['المادة', f.subject], [isTutor ? 'الطالب' : 'المدرّس', isTutor ? f.studentName : f.tutorName], ['التاريخ', f.date]],
      note: { title: 'الدفعة محفوظة', text: 'لن يُحوَّل أي مبلغ أو يُسترد إلى أن تنتهي المراجعة.' }, fine: ['تذكّرت شيئًا آخر؟ رد على هذه الرسالة وسنضيفه إلى البلاغ.'], cta: { label: 'فتح لوحة التحكم', url: isTutor ? url.tutor : url.student } };
    case 'dispute_resolved': return { ...base, tone: raw?.refunded && !isTutor ? 'good' : 'plain', subject: `القرار بشأن ${of}${raw?.refunded ? ': تم استرداد المبلغ' : ''}`, preview: String(d.outcome || 'أنهينا المراجعة.').replace(/<[^>]+>/g, ''), status: 'انتهت المراجعة', title: 'أنهينا المراجعة', hello: hi(me),
      body: [`راجعنا المشكلة المُبلَّغ عنها في ${of}${f.date ? ` يوم ${f.date}` : ''}، وأُغلق البلاغ الآن.`, ...(d.notes ? [`ملاحظات فريقنا: <span dir="auto">${d.notes}</span>`] : [])], note: { title: 'النتيجة', text: `${d.outcome || (raw?.refunded ? 'أُعيد المبلغ إلى الطالب.' : 'لا يُسترد المبلغ، وسيحصل المدرّس على أرباحه كالمعتاد.')}${raw?.refunded && !isTutor ? ' ' + REFUND_DAYS : ''}` },
      cta: { label: 'فتح لوحة التحكم', url: isTutor ? url.tutor : url.student }, fine: ['إذا كانت لديك معلومات جديدة، فرد على هذه الرسالة خلال 7 أيام وسننظر في الأمر مجددًا.'] };

    // ───────── غير ذلك
    case 'referral_qualified': return { tone: 'good', subject: `رصيد بقيمة ${L('€' + d.amount)} لك`, preview: 'أنهى شخص دعوته جلسته الأولى.', status: 'رصيد الدعوة', title: `شكرًا لك. أُضيف ${L('€' + d.amount)} إلى حسابك`, hello: hi(d.referrerName), body: ['أنهى شخص دعوته جلسته الأولى على UniSkilled. يُخصم رصيدك من حجزك القادم تلقائيًا.'], cta: { label: 'عرض دعواتي', url: `${S}/studyhq.html#/refer` }, why: 'تصلك هذه الرسالة لأن شخصًا سجّل عبر رابط دعوتك.' };
    case 'course_request_match': return { tone: 'good', subject: `وجدنا مدرّسًا لمادة ${d.subject}`, preview: 'طلبت منا إبلاغك عند انضمام من يدرّسها.', status: 'طلبك لمادة', title: `يوجد الآن من يدرّس ${d.subject}`, hello: hi(d.studentName), body: [`طلبت مساعدة في مادة <strong>${d.subject}</strong>. انضم إلى UniSkilled مدرّس يدرّسها. اطّلع على ملفه، وأرسل طلبًا إذا وجدته مناسبًا.`], cta: { label: 'عرض من يدرّسها', url: `${S}/find-tutors.html?q=${q(raw?.subject)}` }, why: 'طلبت منا البحث عن هذه المادة. ونرسل هذه الرسالة مرة واحدة لكل طلب.' };
  }
  return null;
}
