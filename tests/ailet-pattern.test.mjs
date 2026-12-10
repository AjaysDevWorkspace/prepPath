import test from 'node:test';
import assert from 'node:assert/strict';
const base=process.env.INTEGRATION_BASE_URL;
function pdfFixture(){const lines=['1. What is two plus two?','A. Three','B. Four','C. Five','D. Six'];const stream='BT /F1 14 Tf 50 750 Td '+lines.map(s=>`(${s}) Tj 0 -24 Td`).join(' ')+' ET';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];let output='%PDF-1.4\n';const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(output));output+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}const xref=Buffer.byteLength(output);output+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;for(const off of offsets.slice(1))output+=`${String(off).padStart(10,'0')} 00000 n \n`;return Buffer.from(output+`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)}
async function request(route,method='GET',data,cookie=''){const res=await fetch(`${base}/api/portal?path=${encodeURIComponent(route)}`,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(data&&!(data instanceof FormData)?{'Content-Type':'application/json'}:{})},body:data?data instanceof FormData?data:JSON.stringify(data):undefined});const json=await res.json().catch(()=>null);return {status:res.status,data:json,cookie:res.headers.get('set-cookie')?.split(';')[0]||''};}

test('AILET pattern: sections by range and subject, real marking, scaled timer, section-wise result',{skip:!base},async()=>{
 const reg=await request('auth/register','POST',{name:'Pattern Student',email:`pattern-${Date.now()}@example.test`,password:'strongpass123'});assert.equal(reg.status,201);const cookie=reg.cookie;
 const patterns=await request('patterns');assert.equal(patterns.status,200);const ailet=patterns.data.find(p=>p.code==='ailet-ug');assert.ok(ailet,'run scripts/seed.sql first');assert.equal(ailet.totalQuestions,150);assert.equal(ailet.duration,120);
 const form=new FormData();form.set('title','AILET pattern fixture, not official');form.set('file',new Blob([pdfFixture()],{type:'application/pdf'}),'ailet-fixture.pdf');const doc=(await request('documents/upload','POST',form,cookie)).data.id;
 const add=async(number,subject)=>{const q=(await request('questions','POST',{documentId:doc,number,text:`Fixture question ${number}`,options:['One','Two','Three','Four']},cookie)).data;const r=await request(`questions/${q.id}`,'PATCH',{correct:['A'],answerStatus:'verified',status:'approved',...(subject?{subject}:{})},cookie);assert.equal(r.status,200,JSON.stringify(r.data));return q.id;};
 const q1=await add(1),q60=await add(60),q90=await add(90,'English'),q200=await add(200);
 const bp=await request(`documents/${doc}/blueprint/${ailet.id}`,'GET',undefined,cookie);assert.equal(bp.status,200,JSON.stringify(bp.data));
 assert.deepEqual(bp.data.sections.map(s=>s.picked),[2,1,0]);assert.deepEqual(bp.data.unassigned,[200]);assert.equal(bp.data.complete,false);assert.equal(bp.data.duration,5);
 const gen=await request(`documents/${doc}/generate-exam`,'POST',{title:'AILET fixture mock',patternId:ailet.id,mode:'timed'},cookie);assert.equal(gen.status,201,JSON.stringify(gen.data));assert.equal(gen.data.duration,5);assert.equal(gen.data.patternId,ailet.id);assert.equal(gen.data.categoryId,ailet.categoryId);
 const attempt=(await request(`exams/${gen.data.id}/attempts`,'POST',undefined,cookie)).data.id;const view=await request(`attempts/${attempt}`,'GET',undefined,cookie);
 assert.deepEqual(view.data.questions.map(q=>[q.id,q.section,q.marks,q.negative]),[[q1,'english',1,0.25],[q90,'english',1,0.25],[q60,'gk',1,0.25]]);assert.equal(view.data.sections.length,3);assert.ok(!view.data.questions.some(q=>q.id===q200));assert.ok(!('correct' in view.data.questions[0]));
 await request(`attempts/${attempt}/responses/${q1}`,'PATCH',{answer:['A']},cookie);await request(`attempts/${attempt}/responses/${q60}`,'PATCH',{answer:['B']},cookie);
 assert.equal((await request(`attempts/${attempt}/submit`,'POST',undefined,cookie)).status,200);const result=await request(`attempts/${attempt}/result`,'GET',undefined,cookie);
 assert.equal(result.data.score.score,0.75);assert.equal(result.data.score.maxScore,3);
 assert.deepEqual(result.data.sections.map(s=>[s.key,s.correct,s.incorrect,s.unanswered,s.score,s.max]),[['english',1,0,1,1,2],['gk',0,1,0,-0.25,1]]);
});

test('passages and analysis: passage set kept together, shown in the test, explanations from a solutions key, topic gaps and feedback',{skip:!base},async()=>{
 const reg=await request('auth/register','POST',{name:'Passage Student',email:`passage-${Date.now()}@example.test`,password:'strongpass123'});const cookie=reg.cookie;
 const ailet=(await request('patterns')).data.find(p=>p.code==='ailet-ug');
 const form=new FormData();form.set('title','Passage fixture, not official');form.set('file',new Blob([pdfFixture()],{type:'application/pdf'}),'passage-fixture.pdf');const doc=(await request('documents/upload','POST',form,cookie)).data.id;
 const ids={};for(const n of [1,2,3,51]){ids[n]=(await request('questions','POST',{documentId:doc,number:n,text:n===51?'Which Article of the Constitution guarantees equality before law?':`According to the passage, what is point ${n}?`,options:['One','Two','Three','Four']},cookie)).data.id;}
 const pg=await request(`documents/${doc}/passages`,'POST',{title:'Directions (Q. 1-2): Read the passage',body:'The rule of law means that no person is above the law and every exercise of power needs a legal source.',from:1,to:2},cookie);assert.equal(pg.status,201,JSON.stringify(pg.data));assert.deepEqual(pg.data.questionNumbers,[1,2]);
 const key=await request(`documents/${doc}/answer-key`,'POST',{text:'1. (a) Explanation: The passage opens with this claim.\n2. B\n3. (c) Sol. Stated in the last line.\n51. (a)'},cookie);assert.equal(key.data.matched,4);assert.equal(key.data.explained,2);
 for(const n of [1,2,3,51]){const qs=(await request(`documents/${doc}/questions`,'GET',undefined,cookie)).data;const q=qs.find(x=>x.number===n);const r=await request(`questions/${q.id}`,'PATCH',{correct:q.correct,answerStatus:'verified',status:'approved'},cookie);assert.equal(r.status,200,JSON.stringify(r.data));}
 const exam=(await request(`documents/${doc}/generate-exam`,'POST',{title:'Passage mock',patternId:ailet.id,mode:'timed'},cookie)).data;
 const attempt=(await request(`exams/${exam.id}/attempts`,'POST',undefined,cookie)).data.id;const view=(await request(`attempts/${attempt}`,'GET',undefined,cookie)).data;
 assert.deepEqual(view.questions.map(q=>q.id),[ids[1],ids[2],ids[3],ids[51]]);const pid=view.questions[0].passageId;assert.ok(pid);assert.equal(view.questions[1].passageId,pid);assert.equal(view.passages[pid].body.startsWith('The rule of law'),true);assert.ok(!('explanation' in view.questions[0]));
 await request(`attempts/${attempt}/responses/${ids[1]}`,'PATCH',{answer:['A']},cookie);await request(`attempts/${attempt}/responses/${ids[2]}`,'PATCH',{answer:['C']},cookie);await request(`attempts/${attempt}/responses/${ids[3]}`,'PATCH',{answer:['D']},cookie);
 await request(`attempts/${attempt}/submit`,'POST',undefined,cookie);const res=(await request(`attempts/${attempt}/result`,'GET',undefined,cookie)).data;
 const r1=res.review.find(q=>q.id===ids[1]);assert.equal(r1.outcome,'correct');assert.equal(r1.explanation,'The passage opens with this claim.');assert.equal(r1.explanationSource,'key');assert.equal(r1.topicLabel,'Reading comprehension');
 assert.equal(res.review.find(q=>q.id===ids[51]).topicLabel,'Polity & constitution');assert.equal(res.review.find(q=>q.id===ids[2]).outcome,'incorrect');
 assert.ok(res.passages[pid]);assert.ok(res.topics.length>=2);assert.ok(res.topics.some(t=>t.status==='gap'));assert.match(res.feedback.headline,/You scored/);assert.ok(res.feedback.points.length>=2);
 const locked=await request(`passages/${pid}`,'PATCH',{body:'Changed body text that is long enough to pass.'},cookie);assert.equal(locked.status,409);
 const note=await request(`questions/${ids[2]}`,'PATCH',{explanation:'Option B restates the second sentence.'},cookie);assert.equal(note.status,200);assert.equal(note.data.explanationSource,'manual');
 assert.equal((await request(`questions/${ids[2]}`,'PATCH',{text:'Edited text after linking'},cookie)).status,409);
});
