const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const G=require('../shared/rules'),U=require('../shared/unit-growth'),P=require('../shared/unit-plugins'),W=require('../shared/warehouse'),A=require('../shared/automatic-fire');
const base=G.models.RGM_79__beam_spray;
function economy(saved){const data=new Map(saved?[['projectgreed.economy.v1',JSON.stringify(saved)]]:[]);let fail=false;const c=vm.createContext({require:require('module').createRequire(path.resolve('shared/economy.js')),module:{exports:{}},structuredClone,ART:G.catalog,localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>{if(fail)throw Error('disk full');data.set(k,v)},removeItem:k=>data.delete(k)}});vm.runInContext(fs.readFileSync('shared/economy.js','utf8'),c);return {E:c.module.exports,fail:()=>fail=true};}

test('lobby refills energy for stored units and ships without repairing damage or charging resources',()=>{
 const ship=Object.values(G.models).find(m=>m.ship&&!m.wip);assert(ship);const {E}=economy();E.creditActivity({id:'energy',matchId:'energy',money:0,supplies:0,inventory:{RGM_79:2,[ship.prefabId]:1},pluginInventory:{generator:1}});E.receiveDeliveries();
 let save=E.snapshot(),item=save.storage.units[0];item.plugins=['generator'];item.en=1;item.hp=123;item.brokenParts={leftArm:true};
 const other=save.storage.units[1];other.en=0;save.storage.ships[0].en=1;
 const live=economy(save),before=live.E.snapshot();assert(live.E.refillStoredEnergy());const after=live.E.snapshot();
 for(const unit of [...after.storage.units,...after.storage.ships]){const model=G.formationModel({unitId:unit.unitId,kitId:unit.kitId,plugins:unit.plugins,unitGrowth:unit.unitGrowth});assert.equal(unit.en,model.en);}
 assert.equal(after.storage.units[0].hp,123);assert(after.storage.units[0].brokenParts.leftArm);assert.equal(after.money,before.money);assert.equal(after.supplies,before.supplies);assert.equal(live.E.refillStoredEnergy(),false);
 const broken=economy(save);broken.fail();assert.throws(()=>broken.E.refillStoredEnergy());assert.equal(broken.E.snapshot().storage.units[0].en,1);
});
test('rental wreck repair costs zero and preserves remaining rental uses',()=>{
 const {E}=economy();E.creditActivity({id:'rental',matchId:'rental',money:0,supplies:0,inventory:{RGM_79:1}});E.receiveDeliveries();const save=E.snapshot(),item=save.storage.units[0];item.rentalUses=3;item.hp=0;item.destroyed=true;item.en=0;item.brokenParts={head:true};const live=economy(save).E,before=live.snapshot();const quote=live.repairQuote([item.id]);assert.equal(quote.items.length,1);assert.equal(quote.supplies,0);assert(live.repairAllStoredUnits(quote));const after=live.snapshot(),fixed=after.storage.units.find(u=>u.id===item.id);assert(fixed.hp>0);assert(!fixed.destroyed);assert.equal(fixed.rentalUses,3);assert.deepEqual(Object.keys(fixed.brokenParts),[]);assert.equal(after.supplies,before.supplies);
});
