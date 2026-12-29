import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url), E=require('../../exam-prep-core.js'), B=require('../../group-booking.js');
test('exam metadata round-trips and does not misclassify old lessons',()=>{
 const meta={kind:'mock',examDate:'2027-01-14',university:'University A',language:'English',topics:'Chapter 1\nChapter 2'};
 assert.deepEqual(E.parseGroup(E.encodeGroup(meta)),meta);
 assert.equal(E.parseGroup('Normal lesson notes'),null);
 assert.equal(E.parseGroup(E.encodeGroup(meta).replace('2027-01-14','2027-02-30')),null);
 assert.throws(()=>E.encodeGroup({...meta,kind:'fake'}));
 assert.throws(()=>E.encodeGroup({...meta,topics:''}));
});
test('only same course and university in existing tutor course records',()=>{
 const p={is_active:true,location:'University A',subjects:['Calculus']}, courses=[{course_name:'Statistics',university:'University B'}];
 assert.equal(E.matches(p,courses,'Statistics','University B'),true);
 assert.equal(E.matches(p,courses,'Statistics','University A'),false);
 assert.equal(E.matches(p,courses,'Calculus','University A'),false);
 assert.equal(E.matches({...p,is_active:false},courses,'Statistics','University B'),false);
});
test('exam requests preserve the date and legacy requests stay legacy',()=>{
 assert.equal(E.requestDate(E.requestNote('2027-01-15','Topics')), '2027-01-15');
 assert.equal(E.requestDate('Group request: Statistics'),null);
 assert.throws(()=>E.requestNote('2027-02-29',''));
 assert.equal(E.link('find-tutors.html',{q:'Calculus & Stats',university:'A',exam:'2027-01-15',prep:'group'},'#request'),'find-tutors.html?q=Calculus+%26+Stats&university=A&exam=2027-01-15&prep=group#request');
});
function sbStub({seat=null,group={tutor_id:'t'},failure=null}={}){
 let inserts=0;return {get inserts(){return inserts;},from(table){let query={select(){return this;},eq(){return this;},maybeSingle(){return Promise.resolve({data:table==='group_session_participants'?seat:table==='group_sessions'?group:{full_name:'Student'}});},insert(data){inserts++;assert.equal(data.status,'awaiting_payment');assert.equal(data.student_id,'s');return this;},single(){return Promise.resolve(failure?{error:failure}:{data:{id:'seat',status:'awaiting_payment'}});}};return query;}};
}
test('new seat uses existing checkout and duplicate booking resumes',async()=>{
 const user={id:'s',user_metadata:{role:'student'}}, sb=sbStub();
 assert.equal(B.destination(await B.reserve(sb,user,'g')),'complete-payment.html?group_participant=seat');
 assert.equal(sb.inserts,1);
 const existing=sbStub({seat:{id:'old',status:'awaiting_payment'}});
 assert.equal(B.destination(await B.reserve(existing,user,'g')),'complete-payment.html?group_participant=old');
 assert.equal(existing.inserts,0);
 assert.equal(B.destination({id:'old',status:'confirmed'}),'studyhq.html#/sessions');
});
test('signed-out/tutor/own group or rejected database insert never proceed to checkout',async()=>{
 const user={id:'s',user_metadata:{role:'student'}};
 await assert.rejects(B.reserve(sbStub(),null,'g'));
 await assert.rejects(B.reserve(sbStub(),{id:'s',user_metadata:{role:'tutor'}},'g'));
 await assert.rejects(B.reserve(sbStub({group:{tutor_id:'s'}}),user,'g'));
 await assert.rejects(B.reserve(sbStub({failure:Error('Full')}),user,'g'));
});
test('public pages link to existing Campus, profile, booking and teaching rather than dashboard copies',()=>{
 const get=f=>readFileSync(new URL('../../'+f,import.meta.url),'utf8');
 assert.match(get('find-tutors.html'),/media\/find\/hero-1080.mp4/);
 assert.match(get('find-tutors.html'),/exam-preparation.html/);
 assert.match(get('exam-preparation.js'),/tutor-profile.html\?id=/);
 assert.match(get('exam-preparation.html'),/tutor-dashboard.html\?tab=groupSessions/);
 assert.match(get('studyhq-tutoring.js'),/ExamPrep\?\.parseGroup/);
 assert.match(get('campus-menu.js'),/exam-preparation.html/);
});

test('exam footer reuses the established bookshelf and request flow',()=>{
 const get=f=>readFileSync(new URL('../../'+f,import.meta.url),'utf8');
 const page=get('exam-preparation.html'),js=get('exam-preparation.js'),css=get('exam-polish.css');
 assert.match(page,/id="examRequestForm"/);
 assert.match(page,/media\/find\/shelf-sunlit-original-3840.webp/);
 assert.match(page,/media\/find\/shelf-sunlit-original-2048.webp/);
 assert.match(page,/id="shelfCourse" name="q"/);
 assert.match(js,/E.link\('find-tutors.html',\{q:shelfInput.value.trim\(\),university:.*prep:'group'\},'#request'\)/);
 assert.match(get('shelf-art.css'),/aspect-ratio:3840\/2303/);
 assert.match(css,/object-fit:contain/);
});
test('both marketplaces have viewport-bounded sticky detail panels on desktop',()=>{
 const css=readFileSync(new URL('../../marketplace-listings.css',import.meta.url),'utf8');
 assert.match(css,/\.market-results>\.market-panel,\.grid>\.market-panel\{position:sticky;top:82px/);
 assert.match(css,/\.market-results>\.market-panel,\.grid>\.market-panel\{max-height:calc\(100vh - 100px\);max-height:calc\(100dvh - 100px\);overflow-y:auto/);
});

test('responsive marketplace artwork uses shared media paths in translated folders',()=>{
 const get=f=>readFileSync(new URL('../../'+f,import.meta.url),'utf8');
 for(const name of ['find-tutors.html','exam-preparation.html']){
  const page=get(name);
  assert.match(page,/srcset="\/media\/find\/shelf-sunlit-original-1080.webp 1080w, \/media\/find\/shelf-sunlit-original-2048.webp 2048w, \/media\/find\/shelf-sunlit-original-3840.webp 3840w"/);
 }
 assert.match(get('exam-preparation.html'),/srcset="\/media\/exam-prep\/group-video-revision-2048.webp 2048w, \/media\/exam-prep\/group-video-revision-4096.webp 4096w"/);
});
