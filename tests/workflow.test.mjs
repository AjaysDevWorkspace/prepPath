import test from 'node:test';
import assert from 'node:assert/strict';
const base=process.env.INTEGRATION_BASE_URL;
function pdfFixture(){const lines=['1. What is two plus two?','A. Three','B. Four','C. Five','D. Six'];const stream='BT /F1 14 Tf 50 750 Td '+lines.map(s=>`(${s}) Tj 0 -24 Td`).join(' ')+' ET';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];let output='%PDF-1.4\n';const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(output));output+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}const xref=Buffer.byteLength(output);output+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;for(const off of offsets.slice(1))output+=`${String(off).padStart(10,'0')} 00000 n \n`;return Buffer.from(output+`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)}
async function request(route,method='GET',data,cookie=''){const res=await fetch(`${base}/api/portal?path=${encodeURIComponent(route)}`,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(data&&!(data instanceof FormData)?{'Content-Type':'application/json'}:{})},body:data?data instanceof FormData?data:JSON.stringify(data):undefined});const json=await res.json().catch(()=>null);return {status:res.status,data:json,cookie:res.headers.get('set-cookie')?.split(';')[0]||''};}
test('register → upload PDF → extract → key → approve → exam → submit → review, with ownership checks',{skip:!base},async()=>{
 const email=`integration-${Date.now()}@example.test`;const reg=await request('auth/register','POST',{name:'Integration Student',email,password:'strongpass123'});assert.equal(reg.status,201);const cookie=reg.cookie;assert.ok(cookie);
 const form=new FormData();form.set('title','Integration fixture, not official');form.set('file',new Blob([pdfFixture()],{type:'application/pdf'}),'fixture.pdf');const upload=await request('documents/upload','POST',form,cookie);assert.equal(upload.status,201,JSON.stringify(upload.data));const doc=upload.data.id;
 const process=await request(`documents/${doc}/process`,'POST',undefined,cookie);assert.equal(process.status,200,JSON.stringify(process.data));assert.equal(process.data.count,1);
 const extracted=await request(`documents/${doc}/questions`,'GET',undefined,cookie);assert.equal(extracted.data.length,1);const q=extracted.data[0];assert.equal(q.correct.length,0);
 const key=await request(`documents/${doc}/answer-key`,'POST',{text:'1. B'},cookie);assert.equal(key.data.matched,1);const updated=await request(`documents/${doc}/questions`,'GET',undefined,cookie);assert.equal(updated.data[0].answerStatus,'needs_review');
 const approve=await request(`questions/${q.id}`,'PATCH',{correct:['B'],answerStatus:'verified',status:'approved'},cookie);assert.equal(approve.status,200);
 const generated=await request(`documents/${doc}/generate-exam`,'POST',{title:'Integration sample exam',duration:10,mode:'timed'},cookie);assert.equal(generated.status,201,JSON.stringify(generated.data));const exam=generated.data.id;
 const start=await request(`exams/${exam}/attempts`,'POST',undefined,cookie);assert.equal(start.status,201);const attempt=start.data.id;
 assert.equal((await request(`attempts/${attempt}/result`,'GET',undefined,cookie)).status,403);
 assert.equal((await request(`attempts/${attempt}/responses/${q.id}`,'PATCH',{answer:['B'],marked:false},cookie)).status,200);
 assert.equal((await request(`attempts/${attempt}/submit`,'POST',undefined,cookie)).data.score,1);
 assert.equal((await request(`attempts/${attempt}/submit`,'POST',undefined,cookie)).data.score,1);
 assert.equal((await request(`attempts/${attempt}/result`,'GET',undefined,cookie)).data.score.accuracy,100);
 const other=await request('auth/register','POST',{name:'Another Student',email:`other-${Date.now()}@example.test`,password:'strongpass123'});assert.equal(other.status,201);
 assert.equal((await request(`documents/${doc}`,'GET',undefined,other.cookie)).status,403);
 assert.equal((await request(`exams/${exam}`,'GET',undefined,other.cookie)).status,403);
 assert.equal((await request(`attempts/${attempt}/result`,'GET',undefined,other.cookie)).status,404);
});
