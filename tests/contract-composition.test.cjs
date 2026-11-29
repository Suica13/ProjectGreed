const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules'),F=require('../shared/contract-forces'),C=require('../shared/contract-mode');
const core=['MS_06FZ','MS_09R2','MS_14F','MS_15F'];
function settings(n,environment='ground',faction='ZEON',era='UC_0079_T1'){return {sweepEra:era,sweepFaction:faction,sweepEnvironment:environment,sweepDifficulty:n};}
function rng(){let seed=123789;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
for(const environment of ['ground','space'])test('N10 '+environment+' draws four comparable main forces through both spawn paths',()=>{
 const s=settings(10,environment),forms=F.selectionFormations(s,G),total=forms.reduce((n,f)=>n+f.weight,0);
 for(const id of core)assert(Math.abs(forms.filter(f=>f.units[0]===id).reduce((n,f)=>n+f.weight,0)/total-.24)<1e-9,id);
 const counts=new Map(),random=rng();let count=0;
 for(let i=0;i<1500;i++)for(const group of F.draw(s,G,random,400,16))for(const m of group.models){counts.set(m.prefabId,(counts.get(m.prefabId)||0)+1);count++;assert(F.modelAllowed(s,m));}
 for(const id of core)assert(Math.abs(counts.get(id)/count-.24)<.025,id+': '+counts.get(id)/count);
 const picked=new Map();for(let seed=1;seed<=200;seed++)for(const e of C.enemies({settings:s},G,seed*17897))picked.set(e.unitId,(picked.get(e.unitId)||0)+1);
 for(const id of core)assert(picked.get(id)>50,id+': '+picked.get(id));
 const rare=forms.filter(f=>f.kits.every(k=>k.every(m=>m.unitTags.includes('MA')||/^MSN_02/.test(m.prefabId)))).reduce((n,f)=>n+f.weight,0)/total;assert(rare<.01);
});
test('N6 to N10 keep middle T2 hulls while gradually introducing marine formations',()=>{
 for(const environment of ['ground','space'])for(let n=6;n<=10;n++){
  const s=settings(n,environment),forms=F.selectionFormations(s,G),sum=forms.reduce((n,f)=>n+f.weight,0);
  const late=forms.filter(f=>f.kits.every(k=>k.every(m=>m.tags.includes('UC_0079_T2')&&!m.tags.includes('UC_0079_T1'))));
  assert(Math.abs(late.reduce((n,f)=>n+f.weight,0)/sum-F.t2Share(n))<1e-9);
  for(const id of core)assert(late.some(f=>f.units[0]===id&&f.weight>0));
 }
});
test('all era/faction difficulty pools remain legal and retain earlier mainstream hulls',()=>{
 for(const [era,factions] of [['UC_0079_T1',['EFSF','ZEON']],['UC_0087_T1',['AEUG','TITANS','NEO_ZEON']],['CE_0071_T1',['OMNI','ZAFT']]])for(const faction of factions)for(const environment of ['ground','space']){
  for(let n=1;n<=10;n++){
   const s=settings(n,environment,faction,era),forms=F.selectionFormations(s,G);
   if(forms){assert(forms.length);assert(forms.every(f=>f.weight>0&&Number.isFinite(f.weight)));for(const f of forms){assert.equal(f.units.length%4,0);for(const kits of f.kits)for(const m of kits){assert(F.modelAllowed(s,m));assert(G.aiTechnologyAllows(m,faction));assert(F.aiKitAllowed(m));assert((m.availableFactions||[m.faction]).includes(faction));assert(environment==='space'?m.adaptability.space>=100:Math.max(m.adaptability.ground,m.adaptability.air)>=100);}}}
   const entries=C.enemies({settings:s},G,n*73131);assert.equal(entries.length,2);for(const e of entries)assert(F.modelAllowed(s,G.models[e.unitId+'__'+e.kitId]));
  }
  const early=F.formations(settings(1,environment,faction,era),G),middle=F.formations(settings(5,environment,faction,era),G);
  if(early&&middle){const ids=new Set(middle.flatMap(f=>f.units));for(const id of early.flatMap(f=>f.units))assert(ids.has(id),era+' '+faction+' lost '+id);}
 }
});
test('generic N10 selection favors medium bands instead of only the most expensive units',()=>{
 const w=F.tierWeights([100,200,300],[1,1,1],10);assert(Math.abs(w[0]/3-.2)<1e-9);assert(Math.abs(w[1]/3-.6)<1e-9);assert(Math.abs(w[2]/3-.2)<1e-9);
});
