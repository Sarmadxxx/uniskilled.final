/* UniSkilled Study Campus — sample data for the preview (studyhq.html?demo=1).
 * Loaded only in preview mode. Nothing here touches the database: changes live in this browser tab
 * and are gone on reload. All names, courses and dates are invented and placed around today. */
(function (root) {
  'use strict';
  function build(now) {
    var H = root.StudyHQ;
    var d0 = H.startOfDay(now);
    function day(n) { return H.iso(H.addDays(d0, n)); }
    function at(n, h, m) { var d = H.addDays(d0, n); d.setHours(h, m || 0, 0, 0); return d.toISOString(); }
    var n = 0;
    function id(p) { n += 1; return p + '-' + n; }
    function item(o) {
      return Object.assign({ id: id('item'), status: 'todo', body: null, url: null, due_at: null, planned_for: null,
        weight_pct: null, estimate_min: null, done_at: null, created_at: at(-20, 9) }, o);
    }
    function book(fid, title, course, pages, page, shelf, dayN) {
      return { id: fid, name: title + '.pdf', path: 'demo/' + fid + '.pdf', sample: true, mime: 'application/pdf', size_bytes: pages * 9000 + 120000, pages: pages, course_label: course, course_key: H.courseKey(course), created_at: at(dayN, 11), text_content: null,
        library: { shelf: shelf, page: page, opened: page ? at(fid === 'file4' ? -1 : dayN + 2, 18) : '' } };
    }
    var exams = [
      { id: 'exam-stat', title: 'Statistics II midterm', course_code: 'STAT 201', exam_date: day(9), topics: ['Sampling distributions', 'Confidence intervals', 'Hypothesis tests', 'Regression'] },
      { id: 'exam-econ', title: 'Microeconomics final', course_code: 'ECON 110', exam_date: day(24), topics: ['Elasticity', 'Market structures', 'Game theory'] }
    ];
    var tasks = [];
    function t(exam, dayN, topic, kind, done, unsure) {
      tasks.push({ id: id('task'), exam_id: exam, day: day(dayN), topic: topic, kind: kind, done_at: done ? at(dayN, 18) : null, unsure: !!unsure, created_at: at(-10, 9) });
    }
    t('exam-stat', -4, 'Sampling distributions', 'learn', true);
    t('exam-stat', -2, 'Confidence intervals', 'learn', false, true); // slipped: shows the early warning in the preview
    t('exam-stat', -1, 'Practice set: sampling', 'practice', false);
    t('exam-stat', 0, 'Hypothesis tests', 'learn', false, true);
    t('exam-stat', 1, 'Confidence intervals', 'review', false, true);
    t('exam-stat', 3, 'Regression', 'learn', false);
    t('exam-stat', 6, 'Hypothesis tests', 'review', false, true);
    t('exam-stat', 8, 'Mock exam', 'practice', false);
    t('exam-econ', -1, 'Elasticity', 'learn', true);
    t('exam-econ', 5, 'Market structures', 'learn', false);
    t('exam-econ', 12, 'Game theory', 'learn', false);
    t('exam-econ', 22, 'Mock exam', 'practice', false);

    var items = [
        item({ kind: 'assignment', course_label: 'STAT 201', title: 'Problem set 4: confidence intervals', due_at: at(2, 23, 59), weight_pct: 10, estimate_min: 180, status: 'doing' }),
        item({ kind: 'assignment', course_label: 'ECON 110', title: 'Essay: price controls in practice', due_at: at(6, 12), weight_pct: 30, estimate_min: 480 }),
        item({ kind: 'assignment', course_label: 'CS 102', title: 'Project 2: text adventure in Python', due_at: at(12, 23, 59), weight_pct: 25, estimate_min: 600 }),
        item({ kind: 'assignment', course_label: 'HIST 230', title: 'Reading response, week 7', due_at: at(1, 9), weight_pct: 5, estimate_min: 60 }),
        item({ kind: 'assignment', course_label: 'CS 102', title: 'Lab 6 reflection', due_at: at(-2, 23, 59), weight_pct: 2, estimate_min: 20 }),
        item({ kind: 'assignment', course_label: 'CS 102', title: 'Lab 5: lists and loops', due_at: at(-3, 23, 59), weight_pct: 3, estimate_min: 90, status: 'done', done_at: at(-4, 20) }),
        item({ kind: 'assignment', course_label: 'HIST 230', title: 'Source analysis: 1916 letters', due_at: at(-8, 12), weight_pct: 10, estimate_min: 240, status: 'done', done_at: at(-9, 16) }),
        item({ kind: 'task', course_label: 'ECON 110', title: 'Outline essay arguments', planned_for: day(0), estimate_min: 45 }),
        item({ kind: 'task', course_label: 'HIST 230', title: 'Read chapter 7 (Hourani)', planned_for: day(1), estimate_min: 60 }),
        item({ kind: 'task', course_label: 'CS 102', title: 'Ask TA about project scope', planned_for: day(3), estimate_min: 15, status: 'blocked', body: 'Waiting for office hours' }),
        item({ kind: 'note', course_label: 'STAT 201', title: 'When to use t instead of z', body: 'Use t when the population standard deviation is unknown and you estimate it from the sample.\nFor large n the two give almost the same interval.' }),
        item({ kind: 'note', course_label: 'STAT 201', title: 'Week 7 lecture: confidence intervals #inference', created_at: at(-6, 10), body: 'Q: When do we use t instead of z?\nA: When the population standard deviation is unknown and estimated from the sample.\nStandard error :: the sample standard deviation divided by the square root of n\nA 95% confidence interval for a mean uses {{1.96}} as the z value.\nWider intervals come from {{smaller samples}} or a higher confidence level.\nSee also [[Hypothesis tests]].' }),
        item({ kind: 'note', course_label: 'STAT 201', title: 'Week 8 lecture: hypothesis tests #inference', created_at: at(-1, 10), body: 'Q: What does a p-value measure?\nA: How likely data this extreme would be if the null hypothesis were true.\nType I error :: rejecting a null hypothesis that is true\nType II error :: failing to reject a null hypothesis that is false\nThe usual significance level is {{0.05}}.\nBuilds on [[Confidence intervals]].' }),
        item({ kind: 'note', course_label: 'ECON 110', title: 'Elasticity #elasticity', created_at: at(-8, 13), body: 'Price elasticity of demand is the percentage change in quantity demanded divided by the percentage change in price.\nQ: What does an elasticity above 1 (in absolute value) mean?\nA: Demand is elastic: quantity reacts more strongly than price.\nInelastic good :: a good whose demand barely changes with price, such as insulin or petrol\nLinked to [[Market structures]] and [[price controls]].' }),
        item({ kind: 'note', course_label: 'CS 102', title: 'Lists and loops #python', created_at: at(-3, 15), body: 'A list is an ordered, changeable collection of items.\nQ: What does range(3) produce?\nA: 0, 1 and 2.\nlen() :: returns the number of items in a list\nA for loop over a list visits {{each item in order}}.' }),
        item({ kind: 'note', course_label: 'HIST 230', title: '1916 letters: context #primary-sources', created_at: at(-9, 11), body: 'Primary source :: a document created at the time by someone involved\nQ: Which three questions do we ask of every source?\nA: Who wrote it, for whom, and why then?\nThe Sykes-Picot agreement was signed in {{1916}}.' }),
        item({ kind: 'note', course_label: 'ECON 110', title: 'Essay feedback from last term', body: 'Lead with the claim. One example per paragraph. Cite the data source under every chart.' }),
        item({ kind: 'resource', course_label: 'CS 102', title: 'Python tutorial (official docs)', url: 'https://docs.python.org/3/tutorial/' }),
        item({ kind: 'resource', course_label: 'STAT 201', title: 'Seeing Theory: visual probability', url: 'https://seeing-theory.brown.edu/' }),
        // Last semester's work (its courses are archived)
        item({ kind: 'assignment', course_label: 'MATH 101', title: 'Problem set 9: integrals', status: 'done', due_at: at(-170, 12), done_at: at(-171, 18), created_at: at(-190, 9) }),
        item({ kind: 'assignment', course_label: 'MATH 101', title: 'Problem set 10: series', status: 'done', due_at: at(-163, 12), done_at: at(-163, 9), created_at: at(-180, 9) }),
        item({ kind: 'assignment', course_label: 'ENG 105', title: 'Final essay', status: 'done', due_at: at(-160, 12), done_at: at(-161, 20), created_at: at(-200, 9) }),
        // Finished work, so "My progress" has something real to show.
        item({ kind: 'task', course_label: 'STAT 201', title: 'Redo week 6 practice questions', status: 'done', done_at: at(-1, 17), created_at: at(-3, 9) }),
        item({ kind: 'task', course_label: 'ECON 110', title: 'Find three sources on rent caps', status: 'done', done_at: at(-2, 14), created_at: at(-4, 9) }),
        item({ kind: 'task', course_label: 'HIST 230', title: 'Read chapter 6 (Hourani)', status: 'done', done_at: at(-8, 19), created_at: at(-10, 9) }),
        item({ kind: 'task', course_label: 'CS 102', title: 'Set up Python on laptop', status: 'done', done_at: at(-9, 20), created_at: at(-11, 9) }),
        item({ kind: 'achievement', title: 'Presented my group’s HIST 230 seminar', body: '15-minute talk on the 1916 letters.', created_at: at(-5, 15) }),
        item({ kind: 'research', course_label: 'ECON 110', title: 'Do rent caps reduce housing supply? (essay)', url: 'https://www.oecd.org/housing/', body: 'https://www.oecd.org/housing/\nhttps://www.diw.de/en\nBerlin rent cap 2020–21: supply of rental flats fell while it applied.', created_at: at(-6, 10), updated_at: at(-2, 14) }),
        item({ kind: 'research', course_label: 'STAT 201', title: 'Which test for small samples?', body: 'https://seeing-theory.brown.edu/', status: 'done', done_at: at(-7, 18), created_at: at(-12, 10) })
    ];

    var monday = H.addDays(d0, -((d0.getDay() + 6) % 7));
    function cls(wd, course, start, end, kind, room) { return { id: id('class'), weekday: wd, course_label: course, start: start, end: end, kind: kind, room: room }; }
    var timetable = [
      cls(1, 'STAT 201', '08:15', '09:45', 'Lecture', 'H 2.03'), cls(1, 'ECON 110', '12:00', '13:30', 'Lecture', 'Audimax'), cls(1, 'CS 102', '14:00', '15:30', 'Lab', 'PC Lab 3'),
      cls(2, 'HIST 230', '10:00', '11:30', 'Seminar', 'R 1.14'), cls(2, 'STAT 201', '14:00', '15:00', 'Tutorial', 'H 0.08'),
      cls(3, 'ECON 110', '08:15', '09:45', 'Lecture', 'Audimax'), cls(3, 'CS 102', '10:00', '11:30', 'Lecture', 'H 1.01'), cls(3, 'STAT 201', '14:00', '15:30', 'Lecture', 'H 2.03'),
      cls(4, 'HIST 230', '10:00', '11:30', 'Lecture', 'R 0.02'), cls(4, 'ECON 110', '13:00', '14:00', 'Tutorial', 'S 3.12'),
      cls(5, 'CS 102', '09:00', '10:30', 'Lab', 'PC Lab 3'), cls(5, 'STAT 201', '12:00', '13:30', 'Lecture', 'H 2.03')
    ];
    // Review history for some cards, so today has cards due and the concept map has strengths.
    var cardStates = {};
    var noteItems = items.filter(function (i) { return i.kind === 'note'; });
    noteItems.forEach(function (n, ni) {
      H.parseCards(n).forEach(function (c, ci) {
        var r = (ni * 3 + ci) % 5;
        if (r === 4) return; // a new card, never reviewed
        cardStates[c.id] = { box: 1 + (r % 4), due: day(r === 0 ? -1 : r === 1 ? 0 : r === 2 ? 3 : 6), reviews: 2 + r, right: 1 + r, last: day(-2 - r) };
      });
    });
    // This week's activity log (no streaks: just which days had study, and how much).
    var log = [];
    for (var k = 0; H.addDays(monday, k) < d0; k++) {
      if (k === 2) continue; // one quiet day
      var base = H.addDays(monday, k);
      log.push({ at: new Date(base.getTime() + 8.5 * 3600000).toISOString(), type: 'review', n: 8 + k * 2, right: 6 + k });
      log.push({ at: new Date(base.getTime() + 16 * 3600000).toISOString(), type: 'focus', minutes: k % 2 ? 50 : 25 });
    }
    [1, 2, 4].forEach(function (k) { var b = H.addDays(monday, k - 7); log.push({ at: new Date(b.getTime() + 9 * 3600000).toISOString(), type: 'review', n: 6 + k, right: 4 + k }); });
    var reflections = [{ week: H.iso(H.addDays(monday, -7)), went: 'Finished problem set 3 two days early.', stuck: 'Regression output: which number answers the question?', aim: 'Start the economics essay outline before Thursday.' }];
    return {
      timetable: timetable, cardStates: cardStates, log: log, reflections: reflections,
      term: { name: 'Winter term 2026/27', start: H.iso(H.addDays(monday, -42)), end: H.iso(H.addDays(monday, 69)) },
      user: { id: 'demo-student', full_name: 'Lina Haddad', university_email_verified: true },
      profile: { university: 'Demo University', degree: 'BSc Economics', year_of_study: 2 },
      follows: [
        { id: 'f1', course_code: 'STAT 201', course_key: 'stat201' },
        { id: 'f2', course_code: 'ECON 110', course_key: 'econ110' },
        { id: 'f3', course_code: 'CS 102', course_key: 'cs102' },
        { id: 'f4', course_code: 'HIST 230', course_key: 'hist230' }
      ],
      exams: exams,
      tasks: tasks,
      // The Exam planner's exams and plans (read-only in Study Campus) and a course finished last term
      planner: exams.filter(function (x) { return x.id === 'exam-stat' || x.id === 'exam-econ'; }),
      tasksByExam: tasks.reduce(function (m, x) { (m[x.exam_id] = m[x.exam_id] || []).push(x); return m; }, {}),
      finished: ['MATH 101', 'ENG 105'],
      terms: [{ id: 'term-1', name: 'Summer term 2026', start: H.iso(H.addDays(monday, -260)), end: H.iso(H.addDays(monday, -150)) }],
      archived: [{ id: 'f5', course_code: 'MATH 101', course_key: 'math101', exam_date: null, term: 'term-1' }, { id: 'f6', course_code: 'ENG 105', course_key: 'eng105', exam_date: null, term: 'term-1' }],
      sessions: [
        { id: 's1', subject: 'STAT 201', tutor_name: 'Omar K.', tutor_id: 'tutor-1', status: 'completed', starts_at: at(-6, 17), duration_minutes: 60 },
        { id: 's2', subject: 'STAT 201', tutor_name: 'Omar K.', tutor_id: 'tutor-1', status: 'confirmed', starts_at: at(2, 17), duration_minutes: 60 },
        { id: 's3', subject: 'CS 102', tutor_name: 'Mia S.', tutor_id: 'tutor-2', status: 'completed', starts_at: at(-13, 15), duration_minutes: 90 },
        { id: 's4', subject: 'Academic writing', tutor_name: 'Daniel R.', tutor_id: 'tutor-3', status: 'completed', starts_at: at(-30, 11), duration_minutes: 60 }
      ],
      items: items,
      files: [
        { id: 'file1', name: 'STAT 201 · Lecture 9 slides.pdf', path: 'demo/1.pdf', sample: true, mime: 'application/pdf', size_bytes: 2412000, pages: 38, course_label: 'STAT 201', course_key: 'stat201', created_at: at(-1, 10),
          text_content: 'Lecture 9: Hypothesis testing. The null hypothesis H0 states there is no effect. A p-value is the probability of data at least this extreme if H0 is true. Use the t-test when the population standard deviation is unknown and the sample is small. Type I error: rejecting a true H0.' },
        { id: 'file2', name: 'ECON 110 · Slide, ' + new Date(at(-2, 12)).getDate() + ' ' + new Date(at(-2, 12)).toLocaleDateString([], { month: 'short' }), path: 'demo/2.jpg', mime: 'image/jpeg', size_bytes: 412000, pages: null, course_label: 'ECON 110', course_key: 'econ110', created_at: at(-2, 12), text_content: null },
        { id: 'file3', name: 'HIST 230 · Reading list.pdf', path: 'demo/3.pdf', sample: true, mime: 'application/pdf', size_bytes: 188000, pages: 4, course_label: 'HIST 230', course_key: 'hist230', created_at: at(-9, 9), text_content: null },
        // The shelves of the library
        book('file4', 'Inference from Samples', 'STAT 201', 412, 186, 'book', -30),
        book('file5', 'Probability Workbook', 'STAT 201', 220, 0, 'book', -28),
        book('file6', 'Regression, Step by Step', 'STAT 201', 305, 61, 'book', -26),
        book('file7', 'Markets and Choice', 'ECON 110', 520, 211, 'book', -40),
        book('file8', 'Games and Strategy', 'ECON 110', 190, 0, 'book', -18),
        book('file9', 'Python from Zero', 'CS 102', 348, 92, 'book', -45),
        book('file10', 'Algorithms in Pictures', 'CS 102', 268, 40, 'book', -21),
        book('file11', 'Reading Primary Sources', 'HIST 230', 164, 164, 'book', -50),
        book('file12', 'The Modern Middle East: A Reader', 'HIST 230', 610, 148, 'book', -35),
        book('file13', 'What a p-value can and cannot tell you', 'STAT 201', 14, 6, 'article', -12),
        book('file14', 'Small samples in field studies', 'STAT 201', 18, 0, 'article', -5),
        book('file15', 'Rent caps and housing supply in six cities', 'ECON 110', 31, 12, 'article', -7),
        book('file16', 'Letters from 1916: who wrote to whom', 'HIST 230', 22, 22, 'article', -14),
        book('file17', 'How beginners read code', 'CS 102', 12, 0, 'article', -4),
        book('file18', 'Shared Housing and Student Budgets', 'ECON 110', 96, 34, 'thesis', -11),
        book('file19', 'Teaching Loops with Drawings', 'CS 102', 88, 0, 'thesis', -9)
      ]
    };
  }
  // "Exam help" in the preview: one invented tutor teaches STAT 201; ECON 110 has none yet.
  function help() {
    return { ready: true, requested: [], tutorsByKey: { stat201: [{ id: 'demo-tutor', name: 'Jonas Weber', course: 'STAT 201', university: 'Demo University', verified: true, mine: true, rate: 22, currency: 'EUR', reviews: 14, stars: 4.9, score: 4.8 }] } };
  }
  // Sample PDFs for the library's reader, written page by page in the browser (short texts by UniSkilled, repeated).
  var TXT = {'STAT 201':[['Samples and populations','A population is every case we want to describe. A sample is the part of it we actually measure. Inference is the step from one to the other, and it only works when we know how the sample was drawn.','In a simple random sample every case has the same chance of being picked. A survey answered only by volunteers does not have this property, however many people reply.'],['The standard error','Draw many samples from the same population and their means will differ. The standard error describes how much they differ. For a mean it is the standard deviation divided by the square root of the sample size.','Because of the square root, four times as many cases are needed to halve the standard error.'],['Confidence intervals','A 95% confidence interval for a mean is the estimate plus and minus about two standard errors. If we repeated the study many times, about 95% of the intervals built this way would contain the true mean.','Use the t distribution when the population standard deviation is unknown and has to be estimated from the sample. The smaller the sample, the more this matters.'],['Testing a hypothesis','The null hypothesis says there is no effect. The p-value is the probability of data at least as extreme as ours if the null hypothesis were true. It is not the probability that the null hypothesis is true.','Rejecting a true null hypothesis is a Type I error. Failing to reject a false one is a Type II error.']],
'ECON 110':[['Demand and price','A demand curve shows how much buyers want at each price, with everything else held fixed. A change in price moves us along the curve. A change in income or taste shifts the whole curve.','This is why two years with the same price can show very different sales.'],['Elasticity','Price elasticity of demand is the percentage change in quantity demanded divided by the percentage change in price. Above one in absolute value, demand is elastic: quantity reacts more strongly than price.','Goods with few substitutes, such as insulin, tend to have inelastic demand.'],['Price ceilings','A price ceiling below the equilibrium price leads to a shortage: buyers want more than sellers offer. Sellers then have to choose who gets the good in some other way, such as waiting lists.','A ceiling above the equilibrium price changes nothing.'],['Games','In a game, the best choice depends on what others choose. A Nash equilibrium is a set of choices where no player gains by changing only their own.','An equilibrium can still be worse for everyone than another outcome, as in the prisoners dilemma.']],
'CS 102':[['Lists','A list is an ordered collection that can change. The first item has index 0, so a list of five items ends at index 4.','Asking for index 5 in that list raises an error.'],['Loops','A for loop visits each item in order. The call range(3) produces 0, 1 and 2. The end value is never included.','A while loop repeats as long as its condition is true, so something inside the loop has to change that condition.'],['Functions','A function gives a name to a piece of work. Values go in as arguments and come back with return.','A function without a return statement gives back None in Python.'],['Sorting','Insertion sort takes one item at a time and places it among the items already sorted. It is quick on short or nearly sorted lists.','On long random lists merge sort does far fewer comparisons.']],
'HIST 230':[['What is a primary source?','A primary source was made at the time by someone involved. A letter from 1916 is a primary source for 1916. A textbook chapter about that letter is a secondary source.','The same object can be both. A 1950 textbook is a primary source for how history was taught in 1950.'],['Three questions','Ask of every source who wrote it, for whom, and why then. The answers tell us what the writer could know and what they wanted the reader to believe.','A private letter and a newspaper report of the same event will rarely agree on everything.'],['The agreement of 1916','The Sykes-Picot agreement was a secret arrangement between Britain and France, with the assent of Russia, about spheres of influence in Ottoman lands. It was made in May 1916.','It became public in November 1917, when the new Russian government published the text.'],['Silence in the archive','Archives keep what offices and families chose to keep. People who could not write, or whose papers nobody saved, are harder to find.','Court records, tax lists and photographs can help to fill part of that gap.']]};
  var KEY = {
    'STAT 201': [['sampling distribution', 'the spread of a statistic over all samples of the same size'], ['standard error', 'the standard deviation of a sampling distribution'], ['confidence interval', 'a range of values built so that a known share of such ranges contains the true value'], ['null hypothesis', 'the claim that there is no effect, kept until the data speak against it'], ['p-value', 'the probability of data at least this extreme if there were no effect'], ['Type I error', 'the rejection of a true claim of no effect'], ['statistical power', 'the probability of finding an effect that is really there'], ['residual', 'the gap between an observed value and the value a model predicts']],
    'ECON 110': [['price elasticity', 'the percentage change in quantity demanded divided by the percentage change in price'], ['price ceiling', 'a legal maximum that sellers may charge'], ['shortage', 'a situation in which buyers want more than sellers offer'], ['opportunity cost', 'the value of the best alternative that is given up'], ['Nash equilibrium', 'a set of choices where no player gains by changing only their own'], ['substitute', 'a good that buyers can use in place of another'], ['marginal cost', 'the added expense of producing one more unit']],
    'CS 102': [['list', 'an ordered collection of items that can change'], ['index', 'the position of an item, counted from zero'], ['argument', 'a value handed to a function when it is called'], ['infinite loop', 'a repetition whose condition never becomes false'], ['insertion sort', 'a method that places one item at a time among those already in order'], ['recursion', 'a technique in which a function calls itself on a smaller problem'], ['variable', 'a name that refers to a stored value']],
    'HIST 230': [['primary source', 'a document or object made at the time by someone involved'], ['secondary source', 'a later account that interprets earlier evidence'], ['provenance', 'the record of where a document comes from and who has held it'], ['archive', 'a place where records are kept in the order their makers used'], ['sphere of influence', 'an area in which one outside power claims special rights'], ['bias', 'a slant in an account that comes from the position of its author'], ['mandate', 'the authority to govern a territory on behalf of the League of Nations']]
  };
  function pdf(it) { it = { title: String(it.name || '').replace(/\.pdf$/i, ''), course: it.course_label, type: /slides/i.test(it.name || '') ? 'slide' : '', pages: Math.min(it.pages || 4, 700) }; const S=TXT[it.course]||TXT['STAT 201'],wide=it.type=='slide',W=wide?720:432,H=wide?405:648,N=it.pages||1,O=[],m=document.createElement('canvas').getContext('2d'),x=s=>s.replace(/[^\x20-\x7e]/g,"'").replace(/[\\()]/g,'\\$&'),fit=(t,s,w)=>{m.font=`${s}px "Times New Roman",serif`;const o=[''];t.split(' ').forEach(k=>{const l=o.length-1,c=(o[l]+' '+k).trim();m.measureText(c).width>w&&o[l]?o.push(k):o[l]=c});return o};
O.push('<</Type/Catalog/Pages 2 0 R>>',null,'<</Type/Font/Subtype/Type1/BaseFont/Times-Roman>>','<</Type/Font/Subtype/Type1/BaseFont/Times-Bold>>');const kids=[];
for(let p=1;p<=N;p++){let c='';const t=(s,f,z,X,Y)=>c+=`BT /F${f} ${z} Tf ${X} ${Y.toFixed(1)} Td (${x(s)}) Tj ET\n`,L=wide?54:50,w=W-2*L;let y;
if(p==N&&N>3&&KEY[it.course]){y=H-(wide?60:84);t('Key terms',2,wide?28:22,L,y);y-=wide?34:36;const z=wide?13:13.5;KEY[it.course].forEach(([a,d])=>{m.font=`bold ${z}px "Times New Roman",serif`;const A=m.measureText(a+': ').width;let r=d.split(' '),l='';while(r.length&&m.measureText(l+' '+r[0]).width<w-A-16)l=(l+' '+r.shift()).trim();t(a+':',2,z,L,y);t(l,1,z,L+A+6,y);y-=z*1.4;if(r.length)fit(r.join(' '),z,w).forEach(q=>{t(q,1,z,L,y);y-=z*1.4});y-=z*.75});t(String(p),1,11,W/2-6,30)}
else if(p==1){y=H*.62;fit(it.title,30,w*.9).forEach(l=>{t(l,2,30,L,y);y-=36});t(it.course,1,14,L,y-8);t('Sample file for the Study Campus preview',1,11,L,40)}
else{const k=(p-2)%(S.length*2),s=S[k>>1],a=k%2;y=H-(wide?70:84);if(!a){fit(s[0],wide?28:22,w).forEach(l=>{t(l,2,wide?28:22,L,y);y-=wide?36:30});y-=8}
const z=wide?19:13.5;(wide?[s[a+1]]:a?[1,2,3].flatMap(j=>{const z=S[((k>>1)+j)%S.length];return j==1?[s[2],z[1]]:[z[2]]}):[s[1],s[2]]).forEach(q=>{fit(q,z,w).forEach(l=>{t(l,1,z,L,y);y-=z*1.48});y-=z*.8});if(!wide&&!a){y-=14;c+=`0.06 0.14 0.38 RG 1.4 w ${L} ${y} m ${L} ${y-120} l ${L+w} ${y-120} l S 0.16 0.66 0.88 RG 2.4 w ${L} ${y-118} m ${L+w*.3} ${y-116} ${L+w*.38} ${y-8} ${L+w*.5} ${y-8} c ${L+w*.62} ${y-8} ${L+w*.7} ${y-116} ${L+w} ${y-118} c S\n`;t('Figure '+p+'. '+s[0]+'.',1,11,L,y-138)}
t(String(p),1,11,W/2-6,30)}
kids.push(O.length+1+' 0 R');O.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${O.length+2} 0 R>>`,`<</Length ${c.length}>>stream\n${c}endstream`)}
O[1]=`<</Type/Pages/Count ${N}/Kids[${kids.join(' ')}]>>`;let s='%PDF-1.4\n';const off=O.map((o,i)=>{const a=s.length;s+=`${i+1} 0 obj${o}endobj\n`;return a}),xr=s.length;s+=`xref\n0 ${O.length+1}\n0000000000 65535 f \n`+off.map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')+`trailer<</Size ${O.length+1}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`;return Uint8Array.from(s,c=>c.charCodeAt(0))}

  root.StudyHQDemo = { build: build, help: help, pdf: pdf };
})(typeof window !== 'undefined' ? window : globalThis);
