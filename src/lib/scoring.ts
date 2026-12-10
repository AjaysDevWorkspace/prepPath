export type ScoredQuestion={id:string;type:string;correct:string[];answerStatus:string;status:string;marks:number;negative:number};
export function evaluate(items:ScoredQuestion[],answers:Record<string,string[]>){
 let correct=0,incorrect=0,unanswered=0,positive=0,negative=0,maxScore=0,excluded=0;
 const details=items.map(q=>{
   if(q.status==='excluded'||q.answerStatus!=='verified'||!q.correct.length){excluded++;return {id:q.id,outcome:'excluded',awarded:0};}
   maxScore+=q.marks;
   const answer=answers[q.id]||[];
   if(!answer.length){unanswered++;return {id:q.id,outcome:'unanswered',awarded:0};}
   const normalized=(xs:string[])=>[...new Set(xs.map(s=>s.trim().toUpperCase()))].sort().join('|');
   const good=q.type==='numerical' ? Math.abs(Number(answer[0])-Number(q.correct[0]))<=0.0001 : normalized(answer)===normalized(q.correct);
   if(good){correct++;positive+=q.marks;return {id:q.id,outcome:'correct',awarded:q.marks};}
   incorrect++;negative+=q.negative;return {id:q.id,outcome:'incorrect',awarded:-q.negative};
 });
 const attempted=correct+incorrect;const score=positive-negative;
 return {correct,incorrect,unanswered,attempted,positive,negative,score,maxScore,excluded,accuracy:attempted?correct/attempted*100:0,percentage:maxScore?score/maxScore*100:0,details};
}
