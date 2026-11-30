const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../shared/profile-migrations'),G=require('../shared/rules'),F=require('../shared/normal-forms');
test('retired heavy ID is absent and new S reward cannot be reached by workshop reattachment',()=>{
 assert(!G.models.HFA_78_3__default);assert(G.models.HFA_78_3_SUPPLY__default);
 assert(!F.family(G.catalog,'RX_78_7').includes('HFA_78_3_SUPPLY'));
 assert(F.options(G.catalog,'HFA_78_3_SUPPLY').some(f=>f.unitId==='RX_78_7'));
 assert(require('../shared/supply-pools.json')[0].grades[0].rewards.some(r=>r.unitIds?.includes('HFA_78_3_SUPPLY')));
});
test('all retired inventory and deliveries removed; plugin totals and unrelated units retained, idempotently',()=>{
 const old={unitId:'HFA_78_3',id:'old',plugins:['frame'],pilotId:'keep-pilot'};
 const current={unitId:'HFA_78_3_SUPPLY',id:'new',plugins:['armor']};
 const value={schemaVersion:4,inventory:{HFA_78_3:1,HFA_78_3_SUPPLY:1},licenses:{HFA_78_3:true,HFA_78_3_SUPPLY:true},kits:{HFA_78_3__default:1},storage:{units:[old,current],ships:[],deliveries:[{...old,id:'delivery',plugins:['antenna']}]}};
 const clean=M.retireStock(value);assert.deepEqual(clean.storage.units,[current]);assert.deepEqual(clean.storage.deliveries,[]);
 assert.deepEqual(clean.inventory,{HFA_78_3_SUPPLY:1});assert.deepEqual(clean.licenses,{HFA_78_3_SUPPLY:true});assert.deepEqual(clean.kits,{});
 assert.deepEqual(clean.pluginInventory,{frame:1,armor:1,antenna:1});assert.equal(M.retireStock(clean),clean);assert.equal(value.storage.units.length,2);
 const counted=M.retireStock({...value,pluginInventory:{frame:5,armor:2,antenna:1}});assert.deepEqual(counted.pluginInventory,{frame:5,armor:2,antenna:1});
});
test('retirement removes only old formation entries and remaps preload indices',()=>{
 const entries=[{unitId:'HFA_78_3'},{unitId:'ColumbusClass'},{unitId:'RGM_79',preload:{carrierIndex:1,hangarId:'Hangar_1'}},{unitId:'RGM_79',preload:{carrierIndex:0,hangarId:'Hangar_1'}}];
 const clean=M.formationUnits(entries);assert.equal(clean.length,3);assert.equal(clean[1].preload.carrierIndex,0);assert(!clean[2].preload);assert.equal(entries[2].preload.carrierIndex,1);
});
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function economy(saved){const data=new Map(saved?[['projectgreed.economy.v1',JSON.stringify(saved)]]:[]);const c=vm.createContext({require:require('module').createRequire(path.resolve('shared/economy.js')),module:{exports:{}},structuredClone,ART:G.catalog,localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}});vm.runInContext(fs.readFileSync('shared/economy.js','utf8'),c);return c.module.exports;}
test('every armor purge reverse option requires that exact original armored chassis',()=>{
 let count=0;for(const p of G.catalog.prefabs)for(const skill of p.skills||[]){
  if(skill.type!=='armor_purge'||!skill.source?.unitId)continue;
  const base=skill.source.unitId;if(!G.catalog.prefabs.some(p=>p.id===base))continue;
  count++;assert(!F.options(G.catalog,base).some(o=>o.reverse&&o.unitId===p.id),p.id);
  assert(F.options(G.catalog,base,p.id).some(o=>o.reverse&&o.unitId===p.id),p.id);
 }assert(count>5);
});
test('physical armor origin survives purge, reload, restore and cannot be borrowed by another chassis',()=>{
 const E=economy();E.creditActivity({id:'armor',matchId:'armor',money:0,supplies:0,inventory:{FA_78_3:1,RX_78_7:1,HFA_78_3_SUPPLY:1}});E.receiveDeliveries();
 let items=E.snapshot().storage.units;const fa=items.find(i=>i.unitId==='FA_78_3'),base=items.find(i=>i.unitId==='RX_78_7'),heavy=items.find(i=>i.unitId==='HFA_78_3_SUPPLY');
 assert.equal(fa.armorOrigin,'FA_78_3');assert.equal(heavy.armorOrigin,'HFA_78_3_SUPPLY');assert(!base.armorOrigin);
 assert.throws(()=>E.transformStock('RX_78_7','FA_78_3',base.id));
 assert(E.transformStock('FA_78_3','RX_78_7',fa.id));
 const loaded=economy(E.snapshot());assert.throws(()=>loaded.transformStock('RX_78_7','HFA_78_3_SUPPLY',fa.id));
 assert(loaded.transformStock('RX_78_7','FA_78_3',fa.id));
 assert(loaded.transformStock('HFA_78_3_SUPPLY','RX_78_7',heavy.id));assert(loaded.transformStock('RX_78_7','HFA_78_3_SUPPLY',heavy.id));
 assert.throws(()=>loaded.transformStock('RX_78_7','HFA_78_3_SUPPLY',base.id));
});
