const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path'),G=require('../shared/rules'),P=require('../shared/unit-plugins');
function economy(saved){let fail=false,writes=0;const data=new Map(saved?[['projectgreed.economy.v1',JSON.stringify(saved)]]:[]);const context=vm.createContext({require:require('module').createRequire(path.resolve('shared/economy.js')),module:{exports:{}},structuredClone,ART:G.catalog,localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>{if(fail)throw Error('disk full');writes++;data.set(k,v)},removeItem:k=>data.delete(k)}});vm.runInContext(fs.readFileSync('shared/economy.js','utf8'),context);return {E:context.module.exports,fail:()=>fail=true,writes:()=>writes};}
test('parts sell for rarity times 250, protect fitted stock and persist atomically',()=>{
 const {E}=economy();E.creditActivity({id:'sale-stock',matchId:'sale-stock',money:0,supplies:0,inventory:{RGM_79:1},pluginInventory:{frame:3,haro:1}});E.receiveDeliveries();
 const item=E.snapshot().storage.units.find(u=>u.unitId==='RGM_79');E.setStoredPlugin(item.id,0,'frame');
 const before=E.snapshot();assert(E.sellPlugin('frame',2));assert.equal(E.snapshot().money,before.money+500);assert.equal(E.snapshot().pluginInventory.frame,1);assert.equal(E.pluginQuantity('frame'),0);
 assert(!E.sellPlugin('frame'));assert(E.sellPlugin('haro'));assert.equal(E.snapshot().money,before.money+1750);assert.equal(E.snapshot().supplies,before.supplies);
 for(const count of [0,-1,1.2,Infinity,NaN,'1'])assert(!E.sellPlugin('frame',count));assert(!E.sellPlugin('missing'));
 assert.equal(JSON.stringify(economy(E.snapshot()).E.snapshot()),JSON.stringify(E.snapshot()));
 const failure=economy(before),saved=JSON.stringify(failure.E.snapshot());failure.fail();assert.throws(()=>failure.E.sellPlugin('haro'),/disk full/);assert.equal(JSON.stringify(failure.E.snapshot()),saved);
});
test('linear seat uses counter reaction and constant incoming damage reduction',()=>{
 const base=G.models.RGM_79__beam_spray,modified=P.apply(base,['linear_seat']);
 assert.equal(modified.counterReaction,10);assert.equal(modified.attackReaction,0);assert.equal(modified.incomingDamageMultiplier,.95);
 assert.equal(modified.mobility,base.mobility);
});
test('all live parts have categorized 32 by 32 PNG icons and five numbered spares exist',()=>{
 const categories=new Set(['攻击','防御','机动','辅助','特殊']);assert.equal(P.catalog.length,54);
 for(const name of [...P.catalog.map(p=>{assert(categories.has(p.category));return p.id;}),...['22','29','36','55','56'].map(n=>'reserved-'+n)]){
  const png=fs.readFileSync('assets/ui/unit-plugins/'+name+'.png');assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),32);assert.equal(png.readUInt32BE(20),32);
 }
});

test('cognitive filter bypasses only mission era limits and cannot be purchased',()=>{
 const base=G.models.RGM_79__beam_spray,model=P.apply(base,['cognitive_filter'],{level:1});
 assert.equal(model.cost,Math.round((base.cost+(base.chassisCost??base.cost)*.1)/25)*25);
 const restrictions={allowedEras:['UC_0087_T1'],ignoreDevelopment:true};
 assert.equal(G.restrictionReason(model,restrictions),'not_allowed');
 assert.equal(G.restrictionReason(model,{...restrictions,allowGrowthEraBypass:true}),null);
 const {E}=economy();for(const merchant of E.merchants)assert.equal(E.pluginOffer(merchant.id,'cognitive_filter'),null);
 E.creditActivity({id:'filter',matchId:'filter',money:0,supplies:0,inventory:{RGM_79:1},pluginInventory:{cognitive_filter:1}});
 E.receiveDeliveries();assert(E.setStoredPlugin(E.snapshot().storage.units[0].id,0,'cognitive_filter'));
});
