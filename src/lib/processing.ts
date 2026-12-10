import { mkdtemp, readdir, rm, writeFile } from 'fs/promises';
import { readStored } from './storage';
import { tmpdir } from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { db } from '@/db';
import { documents, jobs, questions, passages } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { ApiError } from './auth';
const run=promisify(execFile);
import { parseDocument } from './parser.ts';
export { parseQuestions, parseAnswerKey, parseSolutions, parseDocument } from './parser.ts';
async function extractPdf(source:Buffer){
 const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=pathToFileURL(path.join(process.cwd(),'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')).href;
 const task=pdfjs.getDocument({data:new Uint8Array(source),useSystemFonts:true});
 const pdf=await task.promise;
 if(pdf.numPages>50) { await task.destroy(); throw new ApiError(400,'PDF exceeds the 50-page limit.'); }
 const pages:string[]=[];
 for(let i=1;i<=pdf.numPages;i++){
   const content=await (await pdf.getPage(i)).getTextContent();
   const items=content.items.filter((v):v is typeof v & {str:string;transform:number[]}=>'str' in v && 'transform' in v).map(v=>({str:v.str,x:v.transform[4],y:v.transform[5]}));
   const lines:{y:number;parts:{x:number;str:string}[]}[]=[];
   for(const item of items){ let line=lines.find(l=>Math.abs(l.y-item.y)<3); if(!line){line={y:item.y,parts:[]};lines.push(line);} line.parts.push({x:item.x,str:item.str}); }
   pages.push(lines.sort((a,b)=>b.y-a.y).map(l=>l.parts.sort((a,b)=>a.x-b.x).map(p=>p.str).join(' ')).join('\n'));
 }
 await task.destroy(); return pages;
}
async function ocrPdf(source:Buffer,pageCount:number){
 const dir=await mkdtemp(path.join(tmpdir(),'exam-ocr-'));
 const filePath=path.join(dir,'source.pdf');
 try{
   await writeFile(filePath,source);
   await run('pdftoppm',['-f','1','-l',String(pageCount),'-r','180','-png',filePath,path.join(dir,'page')],{timeout:120000});
   const files=(await readdir(dir)).filter(f=>f.endsWith('.png')).sort();
   const pages=[];
   for(const f of files){const {stdout}=await run('tesseract',[path.join(dir,f),'stdout','-l','eng+hin'],{timeout:60000,maxBuffer:10*1024*1024});pages.push(stdout);}
   return pages;
 }catch{throw new ApiError(422,process.env.VERCEL?'This PDF has no selectable text (it looks scanned). Scanned PDFs need OCR, which isn’t available on the hosted site: use a PDF with selectable text, or process it on a local copy with Tesseract installed.':'This PDF has no selectable text. Install pdftoppm and Tesseract with English/Hindi language data for local OCR, then retry.');}
 finally{await rm(dir,{recursive:true,force:true});}
}
export async function processDocument(documentId:string){
 const [doc]=await db.select().from(documents).where(eq(documents.id,documentId));
 if(!doc) throw new ApiError(404,'Document not found.');
 const [job]=await db.insert(jobs).values({documentId,status:'processing',attempts:1,progress:10}).returning();
 await db.update(documents).set({status:'processing',error:null}).where(eq(documents.id,doc.id));
 try{
   const source=await readStored(doc.storagePath);
   let pages=await extractPdf(source);
   if(pages.join('').trim().length<30) pages=await ocrPdf(source,pages.length);
   const {questions:parsed,passages:found}=parseDocument(pages);
   if(!parsed.length) throw new ApiError(422,'No complete multiple-choice questions detected. Try a clearer PDF or enter questions manually in review.');
   await db.transaction(async tx=>{
     await tx.delete(questions).where(eq(questions.documentId,doc.id));
     await tx.delete(passages).where(eq(passages.documentId,doc.id));
     const ids:Record<string,string>={};
     if(found.length){const rows=await tx.insert(passages).values(found.map(p=>({documentId:doc.id,ownerId:doc.ownerId,title:p.title.slice(0,300),body:p.body,page:p.page}))).returning({id:passages.id});found.forEach((p,i)=>{ids[p.key]=rows[i].id;});}
     await tx.insert(questions).values(parsed.map(q=>({documentId:doc.id,ownerId:doc.ownerId,text:q.text,options:q.options,number:q.number,page:q.page,confidence:q.confidence,topic:q.topic,passageId:q.passageKey?ids[q.passageKey]:null})));
     await tx.update(documents).set({status:'awaiting_review',pageCount:pages.length}).where(eq(documents.id,doc.id));
     await tx.update(jobs).set({status:'awaiting_review',progress:100,updatedAt:new Date()}).where(eq(jobs.id,job.id));
   });
   return {count:parsed.length,pages:pages.length,passages:found.length};
 }catch(error){const message=error instanceof Error?error.message:'Processing failed'; await db.update(documents).set({status:'failed',error:message}).where(eq(documents.id,doc.id));await db.update(jobs).set({status:'failed',error:message,updatedAt:new Date()}).where(eq(jobs.id,job.id));throw error;}
}
export async function extractKeyPdf(buffer:Buffer){return (await extractPdf(buffer)).join('\n');}
