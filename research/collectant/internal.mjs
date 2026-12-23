// Fictional cases only. No providers, send operations, customer records or storage adapters.
import assert from 'node:assert/strict';
import { enrollCollectant, nextCollectantTask as task, transitionCollectant, cashReceived, remainingCash, verifierAssessment, hasCurrentApproval, COLLECTANT_CURRENCIES } from '../../src/features/collections/collectant-workflow.ts';
const day='2026-12-14', late='2026-11-01', future='2027-01-01';
const blockers=['unknown','missing_document','approval_pending','agency_dependency','unresponsive','cash_shortfall'];
const start=(blocker='unknown',currency='INR',dueDate=late,cashDueMinor=3500000)=>enrollCollectant([],'fiction', {payer:'Sample buyer',reference:'F-1',currency,dueDate,cashDueMinor,blocker},day);
const change=(s,type,extra={},when=day)=>transitionCollectant(s,{type,expectedRevision:s.revision,reference:'mock-'+s.revision,...extra},when);
function ready(s){
 for(const kind of ['obligor','agreement','delivery']) s=change(s,'evidence',{kind});
 return change(s,'contact',{status:'authorized'});
}
const metrics={states:0,possibleProposals:0,blocked:0,invalidations:0,receiptSplits:0};
for(const b of blockers) for(const currency of COLLECTANT_CURRENCIES) for(const due of [late,day,future]) for(const permission of ['authorized','unknown','objected']) for(let mask=0;mask<16;mask++){
 let s=ready(start(b,currency,due));
 if(mask&1)s=change(s,'claim',{status:'reported'});
 if(mask&2)s=change(s,'pause',{paused:true});
 if(mask&4)s=change(s,'dispute',{open:true});
 if(mask&8)s=change(s,'upstream_claim');
 if(permission!=='authorized')s=change(s,'contact',{status:permission});
 const t=task(s,day);metrics.states++;
 assert.equal(cashReceived(s),0);assert.equal(remainingCash(s),3500000);
 const restricted=permission!=='authorized'||due>day||!!(mask&7);
 if(restricted){assert.notEqual(t.kind,'proposal');assert.throws(()=>change(s,'approve'));metrics.blocked++;continue;}
 assert.equal(t.kind,'proposal');metrics.possibleProposals++;
 const a=change(s,'approve');assert.ok(hasCurrentApproval(a,day));assert.ok(!hasCurrentApproval(a,'2026-12-15'));
 for(const [type,input] of [['claim',{status:'reported'}],['contact',{status:'objected'}],['dispute',{open:true}],['receipt',{amountMinor:1,currency}],['pause',{paused:true}],['evidence',{kind:'delivery'}],['promise',{amountMinor:100,date:future}],['upstream_claim',{}]]){
  const next=change(a,type,input);assert.ok(!hasCurrentApproval(next,day));assert.throws(()=>change(next,'complete'));metrics.invalidations++;
 }
}
for(const currency of COLLECTANT_CURRENCIES) for(let i=1;i<=250;i++){
 let s=ready(start('unknown',currency,late,1001*i));
 for(const n of [i,200*i,800*i]){
  const ref='mock-'+s.revision;s=change(s,'receipt',{currency,amountMinor:n});
  assert.equal(cashReceived(s)+remainingCash(s),1001*i);assert.equal(verifierAssessment(s).independentVerification,false);
  if(remainingCash(s)) assert.throws(()=>change(s,'receipt',{currency,amountMinor:n,reference:ref}));
 }
 assert.equal(remainingCash(s),0);assert.equal(task(s,day).kind,'closed');metrics.receiptSplits++;
}
const inspect=s=>{const t=task(s,day);return [t.kind,t.action||t.title,t.reviewOn]};
const examples={};
for(const b of blockers)examples[b]=inspect(ready(start(b)));
let s=ready(start('agency_dependency'));
examples.upstream=inspect(change(s,'upstream_claim'));
examples.priorToDue=inspect(ready(start('missing_document','INR',future)));
examples.partial=inspect(change(s,'receipt',{currency:'INR',amountMinor:1000000}));
examples.claim=inspect(change(s,'claim',{status:'reported'}));
examples.disputed=inspect(change(s,'dispute',{open:true}));
examples.dueToday=inspect(ready(start('unknown','INR',day)));
examples.tokenPromise=inspect(change(s,'promise',{amountMinor:1,date:'2027-12-14'}));
examples.oldMissingProof=inspect(change(change(start('unresponsive'),'evidence',{kind:'obligor'}),'contact',{status:'authorized'}));
let dates=[];
for(let d of [14,17,20,23]){
 const dt='2026-12-'+d;const t=task(s,dt);dates.push([dt,t.action]);
 if(t.kind==='proposal')s=change(change(s,'approve',{},dt),'complete',{},dt);
}
// Constructed alternatives. Neither effort nor prices are observed.
// A scenario passes only if both time requirements and the given fee ceiling fit.
const profiles=[
 ['routine',8,3,1,2,4],['approval',50,7,2,3,22],['portal',38,7,4,5,25],
 ['dispute',75,12,3,6,65],['dormant',0,12,1,3,35]
];
const economics=[];
for(const [name,base,setup,count,mins,staff] of profiles){
 const row={name,base,assisted:setup+count*mins,costAt600:staff*10+40,timePass:0,bothAtINR:{299:0,499:0,999:0},variants:0};
 for(const factor of [0.75,1,1.25])for(const overhead of [0,5,10])for(const extra of [0,1,2])for(const rate of [300,600,900])for(const effort of [0.75,1,1.5]){
  const usual=base*factor, saved=usual-setup-overhead-(count+extra)*mins;
  const pass=saved>=15 && saved>=0.3*usual;
  row.variants++;if(pass)row.timePass++;
  for(const fee of Object.keys(row.bothAtINR))if(pass&&staff*effort*rate/60+40<=Number(fee))row.bothAtINR[fee]++;
 }
 economics.push(row);
}
// Boundary sweep. These are independent cases, not prevalence estimates.
const gaps={partialPromises:0,partialWaits:0,fullPromises:0,fullWaits:0,earlyObstacles:0,earlyWaits:0};
for(const b of blockers)for(const cur of COLLECTANT_CURRENCIES){
 const state=ready(start(b,cur));
 for(const date of ['2026-12-15','2027-01-14','2027-12-14']) for(const amountMinor of [1,350000,1750000,3499999,3500000]){
  const full=amountMinor===3500000;
  gaps[full?'fullPromises':'partialPromises']++;
  if(task(change(state,'promise',{date,amountMinor}),day).kind==='wait')gaps[full?'fullWaits':'partialWaits']++;
 }
 if(['missing_document','approval_pending'].includes(b))for(const due of ['2026-12-15','2026-12-30','2027-03-14']){
  gaps.earlyObstacles++;
  if(task(ready(start(b,cur,due)),day).kind==='wait')gaps.earlyWaits++;
 }
}
// Human-written fictional brief versus generic status reminder, identical safety restrictions.
// Match the specific next job, not the words or a hypothetical payment.
const trials=[];
function trial(label,state,needed){
 const t=task(state,day);
 const actual=t.action??t.kind;
 const generic=t.kind==='proposal'?'request_status':actual;
 trials.push({label,needed,actual,generic,workflowFit:actual===needed,genericFit:generic===needed});
}
trial('Owner received invoice, date missing',ready(start()),'request_status');
trial('Seller has missing report',ready(start('missing_document')),'resolve_document');
trial('Studio needs approval owner',ready(start('approval_pending')),'identify_approver');
trial('Agency upstream condition unclear',ready(start('agency_dependency')),'clarify_dependency');
trial('Client requests instalments',ready(start('cash_shortfall')),'request_payment_plan');
trial('No answer in six months despite prior calls',ready(start('unresponsive')),'review_escalation');
trial('Missing report before cutoff',ready(start('missing_document','INR',future)),'resolve_document');
trial('Pre-due timesheet approval cutoff',ready(start('approval_pending','INR',future)),'identify_approver');
trial('Only part promised, rest unaddressed',change(ready(start()),'promise',{date:future,amountMinor:1000000}),'review_balance');
trial('Payment claimed',change(ready(start()),'claim',{status:'reported'}),'verify_claim');
trial('Work contested',change(ready(start()),'dispute',{open:true}),'review_dispute');
trial('Full promise pending',change(ready(start()),'promise',{date:future,amountMinor:3500000}),'wait');
trial('Auto invoice already created, reference missing',ready(start('missing_document')),'check_generated_reference');
trial('Advance allocation unclear',ready(start()),'review_balance');
trial('Confirmed independent credit allocation missing',ready(start()),'review_balance');
trial('Within terms and no actionable obstacle',ready(start('unknown','INR',future)),'wait');
const sensitivity=economics.map(row=>{
 const [,ordinary,setup,count,mins,staff]=profiles.find(a=>a[0]===row.name);
 const saved=ordinary-setup-count*mins;
 return {name:row.name,saved,minutesOnlyValueAt600:saved*10,netTimeValueAfterCost:saved*10-row.costAt600,breakEvenHourlyValue:saved<=0?null:Math.ceil(row.costAt600*60/saved),timeOnlySupports499At600:saved*10>=499};
});
const fit={cases:trials.length,workflow:trials.filter(x=>x.workflowFit).length,generic:trials.filter(x=>x.genericFit).length};
// Stress both sides of a purchase. A seller valuing time is not observed willingness to pay.
const twoSided=[];
for(const [name,base,setup,count,mins,staff] of profiles){
 for(const sellerRate of [300,600,1200]){
  const feasible={299:0,499:0,999:0}; let affordableWindow=0;
  for(const baseline of [.75,1,1.25])for(const extraSetup of [0,5,10])for(const extraChecks of [0,1,2])for(const rate of [300,600,900])for(const effort of [.75,1,1.5]){
   const usual=base*baseline,saving=usual-setup-extraSetup-(count+extraChecks)*mins;
   const value=saving*sellerRate/60,cost=staff*effort*rate/60+40;
   if(saving<15||saving<.3*usual)continue;
   if(value>=cost)affordableWindow++;
   for(const price of [299,499,999])if(cost<=price&&price<=value)feasible[price]++;
  }
  twoSided.push({name,sellerRate,variants:243,affordableWindow,feasible});
 }
}
console.log(JSON.stringify({metrics,examples,dates,economics,gaps,fit,sensitivity,trials,twoSided},null,2));
