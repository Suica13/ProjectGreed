const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules'),C=require('../shared/contract-mode'),F=require('../shared/contract-forces');
function fixture(count=1,double=false){
 const e={unitId:'RGM_79',kitId:'machine_gun'},g=G.create(false,17,[[e],[e]],false,{fogMode:'disabled'});
 g.tiles.forEach(r=>r.fill('plain'));g.deployment=null;
 const template=g.units[0],enemy=g.units[1],carriers=[],riders=[];
 const model=double?'BaseJabber':'DodaiYS';const key=Object.keys(G.models).find(k=>G.models[k].prefabId===model);
 for(let i=0;i<count;i++){
  const carrier={...structuredClone(template),id:'sfs-'+i,model:key,x:10,y:10,squadId:'sfs',squadSlot:i,hp:G.models[key].hp,shield:0};carriers.push(carrier);
  for(const [j,h] of G.hangars.of(carrier).filter(h=>h.kind==='sfs').entries()) riders.push({...structuredClone(template),id:'ms-'+i+'-'+j,x:10,y:10,shield:0,embarked:{carrierId:carrier.id,hangarId:h.id,exposed:true,boardRound:null}});
 }
 Object.assign(enemy,{x:10,y:12,en:999999});g.units=[...carriers,...riders,enemy];G.hangars.sync(g);return {g,carriers,riders,enemy};
}
test('four single carriers and four MS share four positions and eight points',()=>{
 const {g,carriers,riders}=fixture(4);assert.equal(G.squadSize(carriers,g),4);assert.equal(G.squadCapacity(carriers[0],g),2);assert(G.squadFits(carriers,g));assert(G.squadFits([...carriers,...riders],g));
 const slots=G.formationSlots(g,carriers[0]);riders.forEach(u=>assert.equal(slots.get(u.id),slots.get(u.embarked.carrierId)));
 assert.equal(G.squadAttackMembers(g,carriers[0]).length,8);
 const double=fixture(2,true);assert.equal(G.squadCapacity(double.carriers[0],double.g),4);assert(G.squadFits(double.carriers,double.g));assert(!G.squadFits([...double.carriers,{...double.carriers[0],id:'extra'}],double.g));
 for(const m of Object.values(G.models)){const h=(m.hangars||[]).filter(h=>h.kind==='sfs');if(h.length)assert.equal(m.transport.slotCost,h.reduce((n,h)=>n+h.capacity,0)*2,m.id);}
});
test('SFS riders use ground or space adaptation and cannot be directly targeted',()=>{
 const {g,carriers,riders,enemy}=fixture();const rider=riders[0],weapon=G.modelOf(enemy).weapons[0];
 assert.equal(G.environmentOf(g,rider),'ground');assert(G.sfsProtected(g,rider));assert(!G.canAttack(g,enemy,rider,weapon));
 g.environment='space';g.mapId='outer_orbit_5v5';g.tiles.forEach(r=>r.fill('space'));assert.equal(G.environmentOf(g,rider),'space');
 carriers[0].hp=0;assert(!G.sfsProtected(g,rider));
});
function shoot(armor=0,exact=false){
 const f=fixture(),{g,carriers,riders,enemy}=f,c=carriers[0],u=riders[0];
 const id='spill-test-'+armor,base=G.models[u.model];G.models[id]={...base,defenses:Object.fromEntries(Object.entries(base.defenses).map(([k,v])=>[k,{...v,flat:armor,percent:0}]))};u.model=id;
 const original=G.modelOf(enemy).weapons[0];const w={...original,hit:1e9,en:0,damageComponents:{shell:10000},attack:{...original.attack,strikes:[{at:0,damageMultiplier:1}]}};
 const estimate=G.estimate(g,enemy,c,w,'counter');c.hp=exact?estimate.damage:1;
 const before=u.hp;const events=G.resolveProjectile(g,enemy,c,w,'counter',false);
 delete G.models[id];return {...f,before,events,damage:before-u.hp};
}
test('SFS loss applies only quarter overflow through normal armor, with no fixed HP/shield loss',()=>{
 const normal=shoot(),armored=shoot(999999),exact=shoot(0,true);
 assert.equal(normal.carriers[0].hp,0);assert(normal.damage>0);assert(normal.damage<normal.before/4,JSON.stringify({damage:normal.damage,before:normal.before}));assert.equal(armored.damage,0);assert.equal(exact.damage,0);
 for(const f of [normal,armored,exact]){assert(!f.riders[0].embarked);const hp=f.riders[0].hp;assert.equal(G.hangars.evacuate(f.g).length,0);assert.equal(f.riders[0].hp,hp);}
});
test('quality weights target three-quarter mean when available and preserve era transitions',()=>{
 const costs=[100,200,300],weights=F.qualityWeights(costs,[1,1,1]);assert(Math.abs(costs.reduce((n,c,i)=>n+c*weights[i],0)/3-150)<1e-6);
 for(let n=6;n<=10;n++){
  const s={sweepEra:'UC_0079_T1',sweepFaction:'ZEON',sweepEnvironment:'ground',sweepDifficulty:n},a=F.formations(s,G),b=F.selectionFormations(s,G);
  const mean=arr=>arr.reduce((v,f)=>v+f.weight*f.kits.reduce((a,k)=>a+k.reduce((n,m)=>n+m.cost,0)/k.length,0)/f.kits.length,0)/arr.reduce((n,f)=>n+f.weight,0);
  assert(mean(b)<=mean(a));const late=arr=>arr.filter(f=>f.kits.every(k=>k.every(m=>m.tags.includes('UC_0079_T2')&&!m.tags.includes('UC_0079_T1')))).reduce((n,f)=>n+f.weight,0);
  assert(Math.abs(late(a)-late(b))<1e-9);assert.equal(F.selectionFormations({...s,friendlyForces:true},G),a);
 }
});
test('contract counts rise 25 percent and N8 through N10 have eight events',()=>{
 const old=[9,12,18,24,30,33,36,39,42,45];for(let n=1;n<=10;n++){assert.equal(C.config(n).initialEnemyCount,Math.round(old[n-1]*1.25));assert.equal(C.config(n).events,n>=8?8:Math.min(n,5));}
});
test('complex terrain biomes are generated deterministically with eight separated objectives',()=>{
 const seen=new Set();for(let seed=1;seed<=200;seed++){
 const settings={sweepEra:'UC_0079_T1',sweepFaction:'ZEON',sweepEnvironment:'ground',sweepDifficulty:8};const map=C.generateMap(G.catalog,settings,seed*1234567);
 seen.add(map.contractLayout.biome);assert.equal(map.contractLayout.locations.length,8);assert.deepEqual(C.generateMap(G.catalog,settings,seed*1234567).tiles,map.tiles);
 }
 for(const b of ['port','mountain','canyon','rainforest'])assert(seen.has(b),b);
});
