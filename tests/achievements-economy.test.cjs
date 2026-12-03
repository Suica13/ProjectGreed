const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const G=require('../shared/rules'),A=require('../shared/achievements'),W=require('../shared/warehouse'),Codec=require('../shared/save-codec');
function economy(saved,fail=false){
 const storage=new Map(saved?[["projectgreed.economy.v1",Codec.stringify(saved)]]:[]);
 const context=vm.createContext({ART:G.catalog,structuredClone,Event,CustomEvent,require:require('node:module').createRequire(require.resolve('../shared/economy')),
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{if(fail)throw Error('disk full');storage.set(k,v)},removeItem:k=>storage.delete(k)}});
 vm.runInContext(fs.readFileSync(require.resolve('../shared/economy'),'utf8'),context);return vm.runInContext('Economy',context);
}
function award(id,updates){return {id,matchId:'match-'+id,kind:'result',money:0,supplies:0,achievementProgress:updates};}
test('server receipts credit once; claims, slots and token/plugin rewards survive codec and reload',()=>{
 const E=economy(),a=award('first',[{id:'pmc',amount:1},{id:'party',amount:1},{id:'filter',amount:1},{id:'jazz',amount:1},{id:'veteran',amount:1},{id:'no-loss',amount:1},{id:'ships',amount:1}]);
 assert(E.creditAward(a));assert.equal(E.creditAward(a),false);assert.equal(E.snapshot().achievements.veteran.progress,1);
 for(const id of ['pmc','party','filter','jazz','no-loss','ships']){assert(E.claimAchievement(id));assert.equal(E.claimAchievement(id),false);}
 assert.equal(E.snapshot().itemInventory['0079t1-token'],40);assert.equal(E.snapshot().itemInventory['thunderbolt-token'],30);assert.equal(E.snapshot().pluginInventory.cognitive_filter,1);
 assert.equal(E.snapshot().storage.slots.units,35);assert.equal(E.snapshot().storage.slots.ships,17);
 const restored=economy(E.snapshot());assert(restored.achievementStatus().find(a=>a.id==='pmc').claimed);assert.equal(restored.claimAchievement('pmc'),false);
 assert.equal(restored.snapshot().storage.slots.units,35);assert.equal(restored.creditAward(a),false);
 assert.equal(E.claimAchievement('veteran'),false);
});
test('failed disk writes grant neither progress nor rewards',()=>{
 const E=economy();E.creditAward(award('ready',[{id:'no-loss',amount:1}]));
 const broken=economy(E.snapshot(),true);assert.throws(()=>broken.claimAchievement('no-loss'),/disk full/);
 assert.equal(broken.snapshot().achievements['no-loss'].claimed,false);assert.equal(broken.snapshot().storage.slots.units,30);
 assert.throws(()=>broken.creditAward(award('fail',[{id:'veteran',amount:2}])),/disk full/);assert.equal(broken.snapshot().achievements.veteran,undefined);
});
test('all capacity rewards fit validated warehouse pages and network profile limits',()=>{
 const E=economy(),s=E.initial();s.baseFacilities={version:2,levels:{hq:5,factory:5,giantFactory:5,beacon:3,academy:5},bonusSlots:{...A.bonusSlots}};
 s.inventory={RGM_79:110+A.bonusSlots.units,Medea:44+A.bonusSlots.ships};s.storage=W.empty();
 const value=E.validate(s),items=[...value.storage.units,...value.storage.ships];
 assert.equal(items.length,154+A.bonusSlots.units+A.bonusSlots.ships);assert.equal(W.profile(items,G.models).length,items.length);
 assert.throws(()=>W.profile([...items,{...items[0],id:'overflow'}],G.models));
 assert.deepEqual(Codec.parse(Codec.stringify(value)),JSON.parse(JSON.stringify(value)));
});
test('real original-kit roles, chassis names and max-level pilots drive collection claims',()=>{
 const E=economy(),s=E.initial();s.inventory={RGM_79:3};s.storage=W.empty();const v=E.validate(s);
 for(const u of v.storage.units)u.unitGrowth={level:6,experience:0,trait:null,elite:null};
 const F=economy(v);assert.equal(F.achievementStatus().find(a=>a.id==='mole').progress,3);assert(F.claimAchievement('mole'));assert.equal(F.snapshot().storage.slots.units,35);
 for(const id of ['RX_78_1','RX_78_2','RX_78_3','RX_78_4_Bst','RX_78_5_Bst','RX_78_6','RX_78_7','RMS_099'])assert(G.models[id+'__'+E.defaultKit(id)],id);
 assert.equal(E.validate(E.initial()).achievements.pmc,undefined);
});
test('real WebSocket extraction produces authoritative achievements and ignores client progress',async t=>{
 const {createServer}=require('../server'),WebSocket=require('ws'),app=createServer({host:'127.0.0.1',port:0});
 const address=await app.listen(),ws=new WebSocket(`ws://127.0.0.1:${address.port}/ws`),frames=[];
 t.after(async()=>{ws.terminate();await app.close();});ws.on('message',data=>frames.push(JSON.parse(data)));
 await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j)});
 async function until(predicate){const end=Date.now()+20000;while(Date.now()<end){const e=frames.find(f=>f.type==='error');assert(!e,JSON.stringify(e));const r=frames.find(predicate);if(r)return r;await new Promise(r=>setTimeout(r,10));}assert.fail('Timed out waiting for server');}
 const E=economy(),v=E.initial();v.inventory={Medea:1};v.storage=W.empty();const s=E.validate(v),items=W.profile(s.storage.ships,G.models),item=items[0];
 ws.send(JSON.stringify({type:'hello',version:require('../project.json').version,mode:'create',room:'ACHIEVEMENTS',roomMode:'sweep',characterFaction:'PMC',name:'Achievement',licenses:{Medea:true},inventory:s.inventory,storedUnits:items}));
 await until(m=>m.type==='joined');let state=await until(m=>m.type==='state'),serial=0;
 async function act(action,fields={}){frames.length=0;const id='achievement-'+ ++serial;ws.send(JSON.stringify({type:'action',action,id,revision:state.revision,...fields}));state=await until(m=>m.type==='state'&&m.ack===id);return state;}
 await act('configure_room',{...state.settings,sweepDifficulty:1,sweepEra:'UC_0079_T1',sweepFaction:'ZEON',sweepEnvironment:'ground'});
 await act('start_game',{formation:[{unitId:item.unitId,kitId:item.kitId,stockId:item.id}],storedUnits:items});await act('confirm_formation');
 const room=app.rooms.get('ACHIEVEMENTS'),player=room.seats[0];assert.equal(room.achievementRun.players[player.id].length,1);
 // Arrange the authoritative battlefield at extraction; the action still traverses /ws.
 room.phase='idle';room.game.team=0;room.game.deployment.fill(true);room.game.contract.turn=20;
 for(const o of room.game.contract.objectives)o.status='completed';
 const actor=room.game.units.find(u=>G.ownerOf(u)===0),zone=require('../shared/contract-mode').extractionZones(room.game.contract)[0];
 Object.assign(actor,{deploymentStaged:false,x:zone.x+1,y:zone.y+1});delete actor.plan;delete actor.pendingMove;
 await act('contract_extract',{matchId:room.matchId,round:room.game.round,phase:'idle',unitId:actor.id,achievementProgress:[{id:'rain',amount:100}]});
 const result=state.economyAwards.find(a=>a.kind==='result');assert(result,'result receipt missing');
 assert.equal(result.achievementProgress.find(a=>a.id==='pmc')?.amount,1);assert(!result.achievementProgress.some(a=>a.id==='rain'));
 assert(E.creditAward(result));assert.equal(E.creditAward(result),false);assert(E.claimAchievement('pmc'));
 assert.equal(E.snapshot().itemInventory['0079t1-token'],10);
});
