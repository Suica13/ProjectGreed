const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const G=require('../shared/rules'), P=require('../shared/unit-plugins'), F=require('../shared/contract-forces');
function economy(saved, fail=false){
 const storage=new Map(saved?[["projectgreed.economy.v1",JSON.stringify(saved)]]:[]),events=[];
 const context=vm.createContext({ART:G.catalog,structuredClone,Event,CustomEvent,
  require:require('node:module').createRequire(require.resolve('../shared/economy')),
  window:{dispatchEvent:e=>events.push(e)},localStorage:{getItem:k=>storage.get(k)??null,
   setItem:(k,v)=>{if(fail)throw Error('disk full');storage.set(k,v)},removeItem:k=>storage.delete(k)}});
 vm.runInContext(fs.readFileSync(require.resolve('../shared/economy'),'utf8'),context);
 return {E:vm.runInContext('Economy',context),events,storage};
}
function owned(id){
 const {E}=economy(), next=E.initial();
 next.money=10000000;next.supplies=10000000;next.inventory={[id]:1};
 next.storage=require('../shared/warehouse').normalize(next.storage,G.models,next.inventory,E.defaultKit);
 return next;
}
test('special license is permanent, atomic and priced from the original chassis',()=>{
 const {E,events}=economy(owned('RX_79_BD_2')),item=E.storedUnits()[0];
 const pilot=G.pilots.createAce('Pilot_EFSF_0079_N_ACE_YUU');
 assert.equal(E.mayProduce('RX_79_BD_3','PMC'),false);
 assert(E.setStoredPilot(item.id,pilot.id,pilot));
 assert(E.hasLicense('RX_79_BD_3'));
 const base=E.productionOffer('RX_79_BD_2','standard'),special=E.productionOffer('RX_79_BD_3','standard');
 assert.equal(special.money,base.money*1.5);assert.equal(special.supplies,base.supplies*1.5);
 assert(E.produce('RX_79_BD_3','standard','PMC'));
 assert.equal(E.quantity('RX_79_BD_3'),1);
 E.setStoredPilot(item.id,null);assert(E.hasLicense('RX_79_BD_3'));
 E.setStoredPilot(item.id,pilot.id,pilot);
 assert.equal(events.filter(e=>e.type==='special-unit-unlocked').length,1);
 const restored=economy(E.snapshot()).E;assert(restored.hasLicense('RX_79_BD_3'));
 const entry={unitId:'RX_79_BD_3',kitId:'standard'};
 assert.equal(G.planFormation([entry],Infinity,{licenses:{RX_79_BD_3:true}}).disabled.length,0);
 assert.doesNotThrow(()=>G.create(false,7,[[entry],[{unitId:'RGM_79',kitId:'machine_gun'}]],false,
  {costLimit:99999,unitCostLimit:99999,seatFormationRules:[{licenses:{RX_79_BD_3:true}},{}]}));
 assert.equal(G.planFormation([entry],Infinity,{}).reasons[0],'pilot_required');
 const bad=economy(owned('RX_79_BD_2'),true);
 assert.throws(()=>bad.E.setStoredPilot(bad.E.storedUnits()[0].id,pilot.id,pilot),/disk full/);
 assert.equal(bad.E.hasLicense('RX_79_BD_3'),false);assert.equal(bad.events.length,0);
});
test('existing special stock unlocks once and every ACE form has a production quote',()=>{
 const {E}=economy(owned('MS_06S_CharCustom'));assert(E.syncSpecialLicenses([]));
 assert(E.hasLicense('MS_06S_CharCustom'));assert.equal(E.syncSpecialLicenses([]),false);
 for(const p of G.catalog.prefabs)for(const f of p.pilotForms||[])
  assert(E.productionOffer(f.unitId,E.defaultKit(f.unitId)),f.unitId);
});
test('event reinforcements halve while patrols retain 75 percent and garrisons stay unchanged',()=>{
 const formations=Array.from({length:128},()=>({models:Array(4).fill({})}));
 for(let n=1;n<=10;n++){
  const room={settings:{sweepDifficulty:n},game:{}};
  assert.equal(F.selectCount(room,formations,true).length,128*F.countScale(n)*.75*.5);
  assert.equal(F.selectCount(room,formations,true,0,'patrol').length,128*F.countScale(n)*.75*.75);
  assert.equal(F.selectCount(room,formations,false,0,'patrol').length,96);
  assert.equal(F.selectCount(room,formations).length,128);
 }
});
test('reserve magazine increases shell and AP damage in combat and preview without buffing beams',()=>{
 const entry={unitId:'RGM_79',kitId:'machine_gun'},g=G.create(false,1,[[entry],[entry]],false,{fogMode:'disabled'});
 g.tiles.forEach(row=>row.fill('plain'));const [a,b]=g.units;
 Object.assign(a,{x:5,y:5});Object.assign(b,{x:6,y:5,shield:0});
 const base=G.models[a.model],model={...base,attackBonuses:{shell:0,beam:0,shooting:0,melee:0},
  defenses:Object.fromEntries(['beam','shell','melee','dp','sp'].map(k=>[k,{percent:0,flat:0}]))};
 G.models.reserve_test=model;a.model=b.model='reserve_test';
 try{for(const channel of ['shell','shellAP','beam']){
  const weapon=require('../shared/weapon-sequence').compile({...base.weapons[0],id:'reserve-test',type:channel==='beam'?'beam':'shell',
   damageComponents:{[channel]:10000},damagePerShot:10000,antiSize:{},targetModifiers:{},requiredParts:[],attack:{steps:[{shots:1,delay:0}]}});
  a.plugins=[];const before=G.estimate(g,a,b,weapon).damage;
  a.plugins=['reserve_magazine'];const after=G.estimate(g,a,b,weapon).damage;
  if(channel==='beam')assert.equal(after,before);
  else {assert(after>before,channel);assert(Math.abs(after-before*1.05)<=25,channel+' final rounding');}
  assert.equal(P.damageTotal({[channel]:10000},G.modelOf(a)),channel==='beam'?10000:10500);
 }}finally{delete G.models.reserve_test}
});
test('Zock phonon cannon is a usable irradiation skill and cannot fire as a normal weapon',()=>{
 const entry={unitId:'MSM_10',kitId:'standard'},g=G.create(false,9,[[entry],[{unitId:'RGM_79',kitId:'machine_gun'}]],false,{costLimit:99999,unitCostLimit:99999,fogMode:'disabled'});
 g.tiles.forEach(row=>row.fill('plain'));const [a,b]=g.units;Object.assign(a,{x:4,y:8});Object.assign(b,{x:7,y:8,shield:0});
 const skill=G.unitSkills(a).find(s=>s.sourceWeapon==='ZN_MSM_10_HighBeamRifle');
 assert.equal(skill.type,'irradiation');assert.equal(skill.name,'声子增幅炮');
 assert(!G.modelOf(a).weapons.some(w=>w.id==='ZN_MSM_10_HighBeamRifle'));
 const en=a.en,event=G.useSkill(g,a,skill.id,5,8);
 assert(event.hits.some(h=>h.unitId===b.id));assert(a.en<en);assert(!G.canUseSkill(g,a,skill.id));
});
