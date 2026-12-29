/* Backwards-compatible exam metadata on existing group lessons. No new booking or payment records. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ExamPrep=api;})(typeof window==='object'?window:globalThis,function(){
  'use strict';
  const prefix='[UniSkilled Exam Prep v1]', types={'revision':'Exam revision','mock':'Mock exam & review'};
  const clean=(v,n=120)=>String(v||'').replace(/[\r\n\u0000-\u001f]/g,' ').trim().slice(0,n);
  const norm=v=>clean(v,300).normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
  function validDate(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;}
  function localDate(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
  function encodeGroup({kind,examDate,university,language,topics}){
    if(!Object.hasOwn(types,kind)||!validDate(examDate)||!clean(university)||!clean(language)||!clean(topics,2000))throw Error('Choose a course, university, exam date, language and topics.');
    return [prefix,'Type: '+kind,'Exam date: '+examDate,'University: '+clean(university),'Language: '+clean(language),'Topics:',String(topics).trim().slice(0,2000)].join('\n');
  }
  function parseGroup(notes){
    const m=String(notes||'').match(/^\[UniSkilled Exam Prep v1\]\nType: (revision|mock)\nExam date: (\d{4}-\d{2}-\d{2})\nUniversity: ([^\r\n]{1,120})\nLanguage: ([^\r\n]{1,120})\nTopics:\n([\s\S]{1,2000})$/);
    return m&&validDate(m[2])?{kind:m[1],examDate:m[2],university:m[3],language:m[4],topics:m[5]}:null;
  }
  function courses(profile,rows){
    if(!profile||profile.is_active===false)return [];
    const result=[], seen=new Set();
    function add(name,university){name=clean(name);university=clean(university);const key=norm(name)+'|'+norm(university);if(name&&university&&!seen.has(key)){seen.add(key);result.push({name,university});}}
    (rows||[]).forEach(c=>add(c.course_name||c.course_code,c.university||profile.verified_university||profile.location));
    // Only actual passed-course records qualify; generic subjects are not evidence of course experience.
    return result;
  }
  function matches(profile,rows,subject,university){return courses(profile,rows).some(c=>norm(c.name)===norm(subject)&&norm(c.university)===norm(university));}
  function requestNote(exam,notes){if(!validDate(exam))throw Error('Choose a valid exam date.');return 'Group request: exam preparation.\nExam date: '+exam+'.\n'+String(notes||'').trim();}
  function requestDate(notes){const m=String(notes||'').match(/^Group request: exam preparation\.\nExam date: (\d{4}-\d{2}-\d{2})\./);return m&&validDate(m[1])?m[1]:null;}
  function link(page,params,hash=''){const q=new URLSearchParams(Object.entries(params).filter(([,v])=>v));return page+(q.size?'?'+q:'')+hash;}
  return {prefix,types,clean,norm,validDate,localDate,encodeGroup,parseGroup,courses,matches,requestNote,requestDate,link};
});
