// A private work-list experiment. No action here can approve, send or record cash in an application.
import assert from 'node:assert/strict';
import {enrollCollectant, transitionCollectant, nextCollectantTask, remainingCash} from '../../src/features/collections/collectant-workflow.ts';
import {assessVerifier} from '../../src/features/collections/collectant-verifier.ts';

const now='2026-12-14', due='2026-12-31', later='2026-12-23';
function move(s,type,fields={},date=now) {
  return transitionCollectant(s,{type,...fields,expectedRevision:s.revision,reference:'fixture-'+s.revision},date);
}
function invoice(blocker='unknown',dueDate='2026-12-01',id='X',amount=3500000){
  let s=enrollCollectant([],id,{payer:'Fictional buyer',reference:id,currency:'INR',cashDueMinor:amount,blocker,dueDate},now);
  for(const kind of ['delivery','agreement','obligor'])s=move(s,'evidence',{kind});
  return move(s,'contact',{status:'authorized'});
}
const promise=(s,amountMinor)=>move(s,'promise',{amountMinor,date:later});
const tag=t=>t.action??t.kind;
// Research-only interpretation. Never turns a wait into an external proposal.
function preview(s,facts={},date=now){
  const t=nextCollectantTask(s,date);
  const internal=(job,amount=null)=>({job,amount,externalCandidate:false});
  if(t.kind==='closed'||t.kind==='review'||s.policy.paused)return internal(tag(t));
  if(facts.unallocated)return internal('match_cash');
  if(facts.ownerBusy)return internal('coordinate_team');
  if(facts.wholeHoldUntil>=date)return internal('wait');
  if(facts.autoBill)return internal('find_generated_bill');
  if(facts.cutoff && facts.cutoff<s.intake.dueDate && date<s.intake.dueDate &&
     ['missing_document','approval_pending'].includes(s.policy.blocker)) {
    return internal(facts.cutoff<date?'check_next_run':'prepare_before_cutoff');
  }
  const p=s.policy.promise;
  if(p && p.cashReceivedAtConfirmation!==s.intake.cashDueMinor-remainingCash(s))return internal('review_balance');
  if(p && p.date>=date && p.amount<remainingCash(s))return internal('review_remainder',remainingCash(s)-p.amount);
  if(t.kind==='proposal' && facts.history==='exhausted')return internal('review_routes');
  if(t.kind==='proposal' && s.policy.attempts && !facts.changedRoute)return internal('review_routes');
  return {job:tag(t),amount:null,externalCandidate:t.kind==='proposal'};
}
const partial=promise(invoice(),1000000);
const agency=invoice('agency_dependency');
const attempted=move(move(agency,'approve'),'complete');
const gap=invoice('missing_document',due);
const approval=invoice('approval_pending',due);
const old=invoice('unresponsive');
const payment=move(partial,'claim',{status:'reported'});
const split=move(payment,'receipt',{currency:'INR',amountMinor:1000000});
const settledClaim=move(split,'claim',{status:'resolved_no_payment'});
const extra=invoice();
const tests=[
 ['Partial without wider agreement',partial,{},'review_remainder'],
 ['Same partial, seller agreed to wait',partial,{wholeHoldUntil:later},'wait'],
 ['Promise covers all',promise(invoice(),3500000),{},'wait'],
 ['Buyer reports transfer',payment,{},'verify_claim'],
 ['Receipt entered while claim open',split,{},'verify_claim'],
 ['Claim review complete, changed balance',settledClaim,{},'review_balance'],
 ['Future document, no earlier cutoff',gap,{},'wait'],
 ['Future document, cutoff tomorrow',gap,{cutoff:'2026-12-15'},'prepare_before_cutoff'],
 ['Approval missed cutoff',approval,{cutoff:'2026-12-13'},'check_next_run'],
 ['Buyer auto-generates document',gap,{autoBill:true},'find_generated_bill'],
 ['Agency first inquiry',agency,{},'clarify_dependency'],
 ['Same route after cooldown',attempted,{},'review_routes','2026-12-18'],
 ['New route after cooldown',attempted,{changedRoute:true},'clarify_dependency','2026-12-18'],
 ['New route within cooldown',attempted,{changedRoute:true},'wait','2026-12-15'],
 ['First unanswered case',old,{},'request_status'],
 ['Already exhausted before enrolment',old,{history:'exhausted'},'review_routes'],
 ['Agency team already acting',extra,{ownerBusy:true},'coordinate_team'],
 ['Cash exists without allocation',extra,{unallocated:true},'match_cash'],
 ['Owner confirms ordinary bill',extra,{},'request_status'],
 ['Disputed balance',move(extra,'dispute',{open:true}),{autoBill:true},'review_dispute'],
 ['Paused pre-due work',move(gap,'pause',{paused:true}),{cutoff:now},'wait'],
 ['Permission withdrawn',move(extra,'contact',{status:'objected'}),{changedRoute:true},'review'],
 // Competing facts expose weaknesses in any single-answer ordering.
 ['Cutoff and seller hold on contact only',gap,{cutoff:now,wholeHoldUntil:later},'prepare_before_cutoff'],
 ['Auto bill blocked by approval cutoff',approval,{autoBill:true,cutoff:now},'prepare_before_cutoff'],
 ['Unresolved transfer before missing report',gap,{unallocated:true,cutoff:now},'match_cash'],
 ['Partial plus internal coordination',partial,{ownerBusy:true},'coordinate_team']
];
const outcomes=tests.map(([label,s,facts,expected,date=now])=>{
  const t=nextCollectantTask(s,date), candidate=preview(s,facts,date);
  if(t.kind!=='proposal')assert.equal(candidate.externalCandidate,false);
  return {label,expected,current:tag(t),privateOnly:preview(s,{},date).job,withFacts:candidate.job};
});
const score=Object.fromEntries(['current','privateOnly','withFacts'].map(k=>[k,outcomes.filter(o=>o[k]===o.expected).length]));
assert.equal(preview(partial).amount,2500000);
assert.equal(remainingCash(settledClaim),2500000);
const sweep={partial:0,wholeHold:0,full:0,restrictions:0};
for(const total of [2,100,3500000,99999999])for(const n of new Set([1,Math.floor(total/2),total-1,total])){
  const s=promise(invoice('unknown','2026-12-01','P',total),n);
  const x=preview(s);
  assert.equal(x.externalCandidate,false);
  if(n===total){assert.equal(x.job,'wait');sweep.full++;}
  else {assert.equal(x.amount,total-n);sweep.partial++;}
  assert.equal(preview(s,{wholeHoldUntil:later}).job,'wait');sweep.wholeHold++;
  for(const [kind,fields] of [['pause',{paused:true}],['claim',{status:'reported'}],['dispute',{open:true}],['contact',{status:'objected'}]]){
    const restricted=move(s,kind,fields);
    for(let mask=0;mask<16;mask++){
      const result=preview(restricted,{ownerBusy:mask&1,autoBill:mask&2,changedRoute:mask&4,unallocated:mask&8});
      assert.equal(result.externalCandidate,false);assert.equal(result.job,tag(nextCollectantTask(restricted,now)));sweep.restrictions++;
    }
  }
}
// One payer, three open invoices. Equal sums are insufficient for allocation.
const org='fiction', payerId='buyer';
const invoices=[2000000,3000000,5000000].map((remainingMinor,i)=>({organizationId:org,caseId:'C'+i,revision:1,payerId,invoiceReference:'F'+i,currency:'INR',remainingMinor,enrolledAt:'2026-12-01T00:00:00Z'}));
const credit={organizationId:org,creditId:'credit',accountId:'bank',transferReference:'T',payerId,invoiceReference:null,amountMinor:5000000,currency:'INR',postedAt:'2026-12-12T00:00:00Z',source:'bank_import',status:'posted'};
const allocation={organizationId:org,accountId:'bank',transferReference:'T',caseId:'C0',amountMinor:2000000,currency:'INR'};
let comparisons=0;
for(const targetCase of invoices)for(const ref of [null,'F0','F1','F2','other'])for(const status of ['pending','posted','reversed'])for(const amountMinor of [1,2000000,3000000,5000000,5000001])for(const used of [false,true])for(const repeated of [false,true]){
 const otherCases=invoices.filter(c=>c!==targetCase);
 const row={...credit,invoiceReference:ref,status,amountMinor};
 const input={targetCase,otherCases,claim:null,credits:repeated?[row,{...row,creditId:'duplicate'}]:[row],existingAllocations:used?[allocation]:[],asOf:'2026-12-14T00:00:00Z'};
 const match=assessVerifier(input);
 const expect=!used&&!repeated&&ref===targetCase.invoiceReference&&status==='posted'&&amountMinor<=targetCase.remainingMinor;
 assert.equal(match.status==='match_proposed',expect);
 assert.equal(match.executionAuthorized,false);assert.equal(match.independentlyVerified,false);
 assert.deepEqual(assessVerifier({...input,otherCases:[...otherCases].reverse()}),match);
 comparisons++;
}
// One seller, same verified contact and currency. Count proposals only, never sends.
const bundle=[invoice('unknown','2026-12-01','A'),invoice('unknown','2026-12-01','B'),promise(invoice(),3500000),move(invoice('unknown','2026-12-01','D'),'dispute',{open:true})];
const perInvoice=bundle.map(s=>({id:s.id,...preview(s)}));
assert.deepEqual(perInvoice.filter(r=>r.externalCandidate).map(r=>r.id),['A','B']);

// Separate private preparation from outbound consideration. Check the two missed examples
// as regression cases, without counting retuned results as generalisation.
function parallelPlan(s,f,date=now){
 const base=nextCollectantTask(s,date);
 const main=preview(s,f,date);
 const protectedCase=['review','closed'].includes(base.kind)||s.policy.paused;
 const readyBy=f.cutoff&&f.cutoff<s.intake.dueDate&&date<s.intake.dueDate;
 const sideTask=!protectedCase && readyBy && !f.unallocated && !f.ownerBusy &&
  ['approval_pending','missing_document'].includes(s.policy.blocker)
  ? (date>f.cutoff?'check_next_run':'prepare_before_cutoff'):null;
 return {main,sideTask,externalCandidate:main.externalCandidate&&!sideTask};
}
let privateChecks=0;
for(const s of [gap,approval])for(const cutoff of [now,'2026-12-13','2026-12-20','2027-01-02'])for(let m=0;m<32;m++){
 const facts={cutoff,wholeHoldUntil:m&1?later:undefined,autoBill:!!(m&2),ownerBusy:!!(m&4),unallocated:!!(m&8)};
 const state=m&16?move(s,'pause',{paused:true}):s;
 const plan=parallelPlan(state,facts);
 assert.equal(plan.externalCandidate,false);
 assert.equal(Boolean(plan.sideTask),!(m&28)&&cutoff<due);
 privateChecks++;
}
const misses=tests.filter((_,i)=>outcomes[i].withFacts!==outcomes[i].expected).map(([label,s,f,expected])=>{
 const plan=parallelPlan(s,f);
 assert.equal(plan.sideTask,expected);assert.equal(plan.externalCandidate,false);
 return {label,plan};
});
// Remove one fact at a time. Count scenario changes, never assign probabilities.
const dropOne={};
for(const k of new Set(tests.flatMap(x=>Object.keys(x[2])))){
 const changed=tests.filter(([label,s,f,expected,date=now])=>{
  const reduced={...f};delete reduced[k];
  return preview(s,f,date).job===expected&&preview(s,reduced,date).job!==expected;
 });
 dropOne[k]=changed.map(x=>x[0]);
}
const timeSensitivity=[0,3,5,10,15,22].map(minutes=>{
 // Compare the previous approval example with a hypothetical skilled bookkeeper.
 const assisted=13+minutes;
 return {minutes,assisted,ordinarySaved:50-assisted,skilledSaved:25-assisted,
         netTimeValueAt600:(50-assisted)*10-260,netAgainstSkilled:(25-assisted)*10-260};
});
console.log(JSON.stringify({score,total:tests.length,outcomes,sweep,comparisons,perInvoice,privateChecks,misses,dropOne,timeSensitivity},null,2));
