const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const G=require('../shared/rules'),U=require('../shared/unit-growth'),P=require('../shared/unit-plugins'),W=require('../shared/warehouse'),A=require('../shared/automatic-fire');
const base=G.models.RGM_79__beam_spray;
function economy(saved){const data=new Map(saved?[['projectgreed.economy.v1',JSON.stringify(saved)]]:[]);let fail=false;const c=vm.createContext({require:require('module').createRequire(path.resolve('shared/economy.js')),module:{exports:{}},structuredClone,ART:G.catalog,localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>{if(fail)throw Error('disk full');data.set(k,v)},removeItem:k=>data.delete(k)}});vm.runInContext(fs.readFileSync('shared/economy.js','utf8'),c);return {E:c.module.exports,fail:()=>fail=true};}
const level=(n,trait=null,elite=null)=>({level:n,experience:0,trait,elite});
test('separate COST thresholds, surplus and immutable selections',()=>{
 let g=U.normalize();for(const [i,mult]of [1.5,4.5,7.5,15,25].entries()){const needed=Math.round(base.cost*mult);assert.equal(U.required(g,base),needed);g=U.gain(g,needed,base);assert.equal(g.level,i+2);assert.equal(g.experience,0);}
 assert.equal(U.required(g,base),0);assert.deepEqual(U.gain(g,999,base),g);assert.equal(U.gain(null,Math.round(base.cost*1.5)+Math.round(base.cost*4.5)+3,base).experience,3);
 assert.throws(()=>U.choose(null,'trait','hp'));g=U.choose(g,'trait','hp');assert.throws(()=>U.choose(g,'trait','en'));assert.equal(U.choose(g,'elite','guts').elite,'guts');
});
test('legacy slots are returned to inventory without repairing chassis',()=>{
 const {E}=economy();E.creditActivity({id:'old',matchId:'old',money:0,supplies:0,inventory:{RGM_79:1},pluginInventory:{frame:1,armor:1,generator:1}});E.receiveDeliveries();
 const save=E.snapshot(),item=save.storage.units[0];delete item.unitGrowth;item.plugins=['frame','armor','generator',null];const old=P.apply(base,item.plugins);item.hp=Math.round(old.hp*.5);item.en=Math.round(old.en*.5);delete save.pluginInventory;
 const migrated=economy(save).E,s=migrated.snapshot().storage.units[0];assert.equal(s.unitGrowth.level,1);assert.deepEqual(Array.from(s.plugins),['frame','armor',null,null,null,null,null,null]);assert.equal(migrated.pluginQuantity('armor'),0);assert.equal(migrated.pluginQuantity('generator'),1);assert.equal(s.hp,Math.round(P.apply(base,s.plugins,s.unitGrowth).hp*.5));
 assert.throws(()=>migrated.setStoredPlugin(s.id,2,'generator'));
});
test('category caps and physical level are enforced by formation rules',()=>{
 for(const role of ['raid','general','support','normal']){
  const model={...base,combatRole:role},caps=U.categoryCaps(role);assert.equal(caps['特殊'],2);
  const defense=P.catalog.filter(p=>p.category==='防御'&&P.allowed(p,model)).slice(0,caps['防御']+1).map(p=>p.id);
  assert.throws(()=>P.normalize(defense,model,level(6)));
 }
 assert.throws(()=>G.validateFormation([{unitId:'RGM_79',kitId:'beam_spray',plugins:['frame','antenna','generator']}],Infinity));
 assert.equal(G.validateFormation([{unitId:'RGM_79',kitId:'beam_spray',unitGrowth:level(2),plugins:['frame','antenna']}],Infinity).length,1);
});
test('trait scaling, elite attributes and base-cost requirements',()=>{
 for(const trait of U.traits){const m=P.apply(base,[],level(6,trait.id));assert(Number.isFinite(m.cost));assert.equal(U.required(level(5,trait.id),base),base.cost*25);}
 assert.equal(U.effects(level(2,'hp')).hpPercent,.05);assert(Math.abs(U.effects(level(6,'hp')).hpPercent-.15)<1e-9);
 assert.equal(P.apply(base,[],level(6,null,'bird_eye')).sensors.sight,Math.round(base.sensors.sight*1.25));
 assert.equal(P.apply(base,[],level(6,null,'mobile_warrior')).speed,Math.round(base.speed*1.05));
 assert.equal(P.apply(base,[],level(6,null,'limit_break')).move,base.move+1);
});
test('XP receipts deduplicate; selections persist and failed saves roll back',()=>{
 const {E}=economy();E.creditActivity({id:'unit',matchId:'unit',money:0,supplies:0,inventory:{RGM_79:1}});E.receiveDeliveries();const item=E.snapshot().storage.units[0],model=G.models[item.unitId+'__'+item.kitId];
 const award={id:'xp',matchId:'battle',money:0,supplies:0,unitExperience:[{stockId:item.id,points:model.cost*107}]};assert(E.creditAward(award));assert(!E.creditAward(award));assert.equal(E.snapshot().storage.units[0].unitGrowth.level,6);
 assert(E.chooseUnitGrowth(item.id,'trait','hp'));assert(E.chooseUnitGrowth(item.id,'elite','guts'));assert.throws(()=>E.chooseUnitGrowth(item.id,'trait','en'));assert.equal(economy(E.snapshot()).E.snapshot().storage.units[0].unitGrowth.elite,'guts');
 const broken=economy();broken.E.creditActivity({id:'b',matchId:'b',money:0,supplies:0,inventory:{RGM_79:1}});broken.E.receiveDeliveries();const stored=broken.E.snapshot().storage.units[0];broken.E.creditAward({...award,id:'xp2',unitExperience:[{stockId:stored.id,points:model.cost*3}]});broken.fail();assert.throws(()=>broken.E.chooseUnitGrowth(stored.id,'trait','hp'),/disk full/);assert.equal(broken.E.snapshot().storage.units[0].unitGrowth.trait,null);
});
test('guts is once per battle and continuation once per round, only on hostile kills',()=>{
 const actor={team:0,hp:0,en:0,unitGrowth:level(6,null,'guts')};assert(U.survive(actor));assert.equal(actor.hp,1);actor.hp=0;assert(!U.survive(actor));
 actor.hp=10;actor.unitGrowth=level(6,null,'continuation');const game={round:2},dead={team:1,hp:0};U.kill(game,actor,dead,base);const hp=actor.hp;U.kill(game,actor,dead,base);assert.equal(actor.hp,hp);game.round++;U.kill(game,actor,{team:0,hp:0},base);assert.equal(actor.hp,hp);U.kill(game,actor,dead,base);assert(actor.hp>hp);
});
test('masters lift weapon round caps while retaining skill caps',()=>{
 const weapon={type:'melee',attackRounds:3,maxUsesPerTurn:1},g={round:1},fake={modelOf:u=>({speed:200,weapons:[weapon]})};
 const unit={unitGrowth:level(6,null,'melee_master')};assert(A.roundCount(fake,g,unit,weapon,true)>1);
 const ranged={type:'shell',slot:'primary',attackRounds:3,maxUsesPerTurn:1};unit.unitGrowth.elite='shooting_master';assert(A.roundCount(fake,g,unit,ranged)>1);
 assert.equal(A.roundCount(fake,g,unit,{...ranged,slot:'skill'}),1);
});
test('era exception only applies when allowed by contract or mission rules',()=>{
 const modified=P.apply({...base,tags:['UC_0093_T1']},[],level(6,null,'cognitive_filter'));
 const restrictions={allowedEras:['UC_0079_T1'],ignoreDevelopment:true};
 assert.equal(G.restrictionReason(modified,restrictions),'not_allowed');
 assert.equal(G.restrictionReason(modified,{...restrictions,allowGrowthEraBypass:true}),null);
 assert.equal(G.restrictionReason(base,{...restrictions,allowedEras:['AD_2307_T1'],allowGrowthEraBypass:true}),'not_allowed');
});
test('guts and continuation run during real projectile resolution',()=>{
 const g=G.create(false,3,[[{unitId:'RGM_79',kitId:'beam_spray',unitGrowth:level(6,null,'continuation')}],[{unitId:'RGM_79',kitId:'beam_spray',unitGrowth:level(6,null,'guts')}]]),[a,b]=g.units;
 a.x=2;a.y=4;b.x=3;b.y=4;g.tiles[4][2]=g.tiles[4][3]='plain';b.shield=0;b.hp=1;a.hp=10;
 const w={...G.modelOf(a).weapons[0],hit:10000,baseHit:10000,damageComponents:{beam:10000000}};
 for(let i=0;i<15&&!b.growthGutsUsed;i++)G.resolveProjectile(g,a,b,w,'counter');
 assert(b.growthGutsUsed);assert.equal(b.hp,1);assert.equal(a.hp,10);
 for(let i=0;i<15&&b.hp>0;i++)G.resolveProjectile(g,a,b,w,'counter');
 assert(b.hp<=0);assert(a.hp>10);assert.equal(a.growthRecoveryRound,g.round);
});
test('fortress also reduces damage from burning',()=>{
 const g=G.create(false,3,[[{unitId:'RGM_79',kitId:'beam_spray'}],[{unitId:'RGM_79',kitId:'beam_spray'}]]),a=g.units[0];
 a.burning={expiresRound:100,hpPercent:10};const ordinary=G.tickBurning(g).find(e=>e.unitId===a.id);assert(ordinary);
 a.hp=G.modelOf(a).hp;delete a.burning.lastTickRound;a.unitGrowth=level(6,null,'fortress');
 const reduced=G.tickBurning(g).find(e=>e.unitId===a.id);assert(reduced);assert(reduced.damage<ordinary.damage);
});

test('configured gifts and rentals preserve growth, choices and physical plugin ownership',()=>{
 const {E}=economy(),gift={unitId:'RGM_79',count:1,plugins:['frame','antenna'],unitGrowth:level(6,'hp','guts')},
 rental={...gift,unitGrowth:level(6),uses:2};
 const award={id:'configured',matchId:'configured',money:0,supplies:0,unitRewards:[gift],rentals:[rental]};
 assert(E.creditActivity(award));assert(!E.creditActivity(award));E.receiveDeliveries();
 let items=E.snapshot().storage.units;const owned=items.find(i=>!i.rentalUses),rent=items.find(i=>i.rentalUses);
 assert.equal(owned.unitGrowth.elite,'guts');assert.equal(owned.plugins[1],'antenna');assert.equal(E.pluginQuantity('frame'),0);
 assert.throws(()=>E.chooseUnitGrowth(owned.id,'trait','en'));
 assert(E.chooseUnitGrowth(rent.id,'trait','en'));assert(E.chooseUnitGrowth(rent.id,'elite','bird_eye'));
 assert(E.clearStoredPlugins(owned.id));assert.equal(E.pluginQuantity('frame'),1);
 const restored=economy(E.snapshot()).E.snapshot().storage.units.find(i=>i.id===rent.id);assert.equal(restored.unitGrowth.elite,'bird_eye');assert.equal(restored.plugins[1],'antenna');
});
test('active contact loans migrate to level six, can fit parts and choose permanent skills',()=>{
 const {E}=economy();E.creditActivity({id:'loan-base',matchId:'loan-base',money:0,supplies:0,inventory:{RGM_79:1},pluginInventory:{frame:1}});E.receiveDeliveries();
 const save=E.snapshot(),item=save.storage.units[0];item.contactLoan='anaheim-8';save.contactTasks=[{id:'anaheim-8',status:'accepted',progress:0,loanTracking:true}];
 const loaded=economy(save).E,loan=loaded.snapshot().storage.units[0];assert.equal(loan.unitGrowth.level,6);
 assert(loaded.setStoredPlugin(loan.id,0,'frame'));assert.equal(loaded.pluginQuantity('frame'),0);
 assert(loaded.chooseUnitGrowth(loan.id,'trait','hp'));assert(loaded.chooseUnitGrowth(loan.id,'elite','guts'));
 const reload=economy(loaded.snapshot()).E;assert.equal(reload.snapshot().storage.units[0].plugins[0],'frame');
 const ready=reload.snapshot();ready.contactTasks[0].status='ready';ready.contactTasks[0].progress=999;
 const deliver=economy(ready).E;assert(deliver.completeContactTask('anaheim-8'));assert.equal(deliver.pluginQuantity('frame'),1);
 assert(!deliver.snapshot().storage.units.some(i=>i.id===loan.id));
});

test('slot progression caps at six and legacy final slots return to inventory',()=>{
 assert.deepEqual([1,2,3,4,5,6].map(n=>U.slotCount(level(n))),[2,3,4,5,6,6]);
 for(const index of [6,7]){
  const slots=Array(8).fill(null);slots[index]='frame';
  assert.throws(()=>P.normalize(slots,base,level(5)));
  assert.throws(()=>P.normalize(slots,base,level(6)));
  assert.equal(U.slotLevel(index),null);
 }
 const {E}=economy();E.creditActivity({id:'eight-slots',matchId:'eight-slots',money:0,supplies:0,unitRewards:[{unitId:'RGM_79',count:1,unitGrowth:level(6)}],pluginInventory:{frame:1}});E.receiveDeliveries();
 const id=E.snapshot().storage.units[0].id;
 assert.throws(()=>E.setStoredPlugin(id,6,'frame'));
 assert.throws(()=>E.setStoredPlugin(id,7,'frame'));
 const save=E.snapshot();save.storage.units[0].plugins[7]='frame';
 const loaded=economy(save).E;
 assert.equal(loaded.snapshot().storage.units[0].plugins[7],null);
 assert.equal(loaded.pluginQuantity('frame'),1);
 assert.equal(economy(loaded.snapshot()).E.pluginQuantity('frame'),1);
 for(const index of [6,7]) {
  const legacy={...save.storage.units[0],plugins:Array(8).fill(null)};
  legacy.plugins[0]='frame';legacy.plugins[index]='generator';
  const migrated=W.condition(legacy,base);
  assert.equal(migrated.plugins[0],'frame');
  assert.equal(migrated.plugins[index],null);
 }
});
