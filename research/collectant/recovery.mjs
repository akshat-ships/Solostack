// Internal sensitivity analysis only. No eligibility, filing or contact decisions.
// INR amounts. Model fee points are sensitivity anchors, not quotes or additive stages.
import assert from 'node:assert/strict';
const amounts=[5000,10000,25000,35000,75000];
const feePoints=[0,1000,2750,5000];
const fixed=540; // 15 minutes of seller time at 600/h plus 390 of assumed service cost
const rows=[];
for(const balance of amounts) for(const fee of feePoints) for(const otherCosts of [0,1500,5000]){
 const cost=fixed+fee+otherCosts;
 for(const share of [1,0.5,0.25]){
  const extraCashIfSuccessful=balance*share;
  const breakEven=cost/extraCashIfSuccessful;
  const netIfSuccessful=extraCashIfSuccessful-cost;
  assert.equal(breakEven>=1,netIfSuccessful<=0);
  assert.ok(Math.abs(breakEven*extraCashIfSuccessful-cost)<1e-8);
  rows.push({balance,fee,otherCosts,share,cost,netIfSuccessful,requiredProbabilityPercent:+(100*breakEven).toFixed(2),noPositiveUpside:netIfSuccessful<=0});
 }
}
const example=(balance,fee,share=1,otherCosts=0)=>rows.find(r=>r.balance===balance&&r.fee===fee&&r.share===share&&r.otherCosts===otherCosts);
assert.equal(example(5000,2750,0.5).netIfSuccessful,-790);
assert.equal(example(35000,2750).requiredProbabilityPercent,9.4);
assert.equal(example(25000,2750).requiredProbabilityPercent,13.16);
assert.equal(example(5000,5000).netIfSuccessful,-540);
const counts=amounts.map(balance=>({balance,scenarios:rows.filter(r=>r.balance===balance).length,noPositiveUpside:rows.filter(r=>r.balance===balance&&r.noPositiveUpside).length}));
console.log(JSON.stringify({fixed,counts,rows},null,2));
