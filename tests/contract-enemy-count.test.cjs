const test=require('node:test'),assert=require('node:assert/strict'),F=require('../shared/contract-forces');
test('initial quota normalization receives all configured formations',()=>{
 for(let n=1;n<=6;n++){
  const room={settings:{sweepDifficulty:n},game:{}},formations=Array.from({length:120},(_,i)=>({id:i,models:Array(i%3?3:6).fill({})}));
  let proposed=0,retained=0;
  for(const formation of formations){
   proposed+=formation.models.length;const selected=F.selectCount(room,[formation]);
   for(const f of selected){assert.equal(f,formation);retained+=f.models.length;}
   assert.equal(retained,proposed);
  }
 }
});
test('reinforcement count quotas remain private and reset per game',()=>{
 const room={settings:{sweepDifficulty:6},game:{}},formation={models:[{},{},{}]};
 const selected=Array.from({length:64},()=>F.selectCount(room,[formation],true).length);
 assert.equal(selected.reduce((a,b)=>a+b,0),36);
 const other={settings:room.settings,game:{}};assert.equal(F.selectCount(other,[formation],true).length,selected[0]);
 assert.deepEqual(Object.keys(room.game),[]);
});

test('N6-N10 lower event budgets across eras while pressure still grows',()=>{
 for(const era of ['UC_0079_T1','UC_0087_T1','CE_0071_T1']){
  let previous=0;
  for(let n=6;n<=10;n++){
   const room={settings:{sweepEra:era,sweepDifficulty:n},game:{contract:{players:1}}};
   const actual=F.budget(room,10000),old=Math.round(10000*1.25*1.15*(1+(n-5)/10)/25)*25;
   assert(actual<old);assert(actual>previous);previous=actual;
  }
 }
});
test('all reinforcement tiers retain 75 percent of their previous quota over whole squads',()=>{
 for(let n=1;n<=10;n++){
  const room={settings:{sweepDifficulty:n},game:{}},formations=Array.from({length:64},()=>({models:Array(4).fill({})}));
  assert.equal(F.selectCount(room,formations,true).length,64*F.countScale(n)*.75);
 }
});
