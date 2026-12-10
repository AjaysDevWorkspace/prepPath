import 'dotenv/config';
import pg from 'pg';
import { hash } from 'bcryptjs';
import { randomUUID } from 'crypto';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
const client=await pool.connect();
const owner='seed-content-owner';const examId='seed-sample-awareness';
const samples=[
 {id:'seed-sample-q1',number:1,text:'Which planet is known as the Red Planet?',options:['Venus','Mars','Jupiter','Saturn'],correct:['B'],subject:'General Science',explanation:'Mars appears reddish because of iron oxide on its surface.'},
 {id:'seed-sample-q2',number:2,text:'What is the value of 12 × 5?',options:['50','55','60','65'],correct:['C'],subject:'Quantitative Aptitude',explanation:'Multiplying 12 by 5 gives 60.'},
 {id:'seed-sample-q3',number:3,text:'Which word is a synonym of “brief”?',options:['Lengthy','Concise','Distant','Ancient'],correct:['B'],subject:'English Language',explanation:'Concise means short and clear, like brief.'}
];
try{
 await client.query('BEGIN');
 await client.query('INSERT INTO users (id,name,email,password,role) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING',[owner,'PrepPath Sample Content','sample-content@preppath.invalid',await hash(randomUUID(),12),'manager']);
 await client.query('INSERT INTO exams (id,title,description,category_id,owner_id,visibility,mode,duration,instructions) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING',[examId,'Sample Practice · General Awareness','Fictional practice questions created for demonstration. Not an official previous-year paper.','cat-ssc-cgl',owner,'published','timed',15,'Choose one answer per question. This is sample educational content, not an official examination.']);
 for(const q of samples){await client.query('INSERT INTO questions (id,owner_id,number,text,type,options,correct,answer_status,status,subject,explanation,confidence,marks,negative) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (id) DO NOTHING',[q.id,owner,q.number,q.text,'single',JSON.stringify(q.options),JSON.stringify(q.correct),'verified','approved',q.subject,q.explanation,1,1,0.25]);await client.query('INSERT INTO exam_questions (id,exam_id,question_id,position,marks,negative) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (exam_id,question_id) DO NOTHING',[randomUUID(),examId,q.id,q.number,1,0.25]);}
 await client.query('COMMIT');console.log('Seeded clearly labeled fictional sample exam.');
}catch(e){await client.query('ROLLBACK');console.error(e);process.exitCode=1;}finally{client.release();await pool.end();}
