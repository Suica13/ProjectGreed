const test = require("node:test"),
  assert = require("node:assert/strict");
const G = require("../shared/rules"),
  C = require("../shared/contract-mode"),
  { createRoomEngine } = require("../shared/room-engine");
function fixture(t, { difficulty = 6, environment = "ground", seed = 1936384585, players = 1, era = "UC_0079_T1", faction = "ZEON", alliedFaction, validateEraRules = false, contactTasks = [], secondContactTasks = null, aiDelayMs = 999999, roomReturnMs = 999999, deploy = true } = {}) {
  let serial = 0;
  const frames = new Map(),
    errors = [];
  const engine = createRoomEngine({
    // Exercise era mechanics independently of the temporary era lobby policy.
    rules: {...G,validateOpenContent(){}},
    randomId: () => "contract-" + ++serial,
    randomToken: () => "token-" + ++serial,
    randomSeed: () => seed,
    aiDelayMs,
    roomReturnMs,
    send: (ws, m) => {
      if (m.type === "state") frames.set(ws, m);
      if (m.type === "error") errors.push(m.message);
    },
  });
  t.after(() => engine.close());
  const clients = Array.from({ length: players + 1 }, () => ({ readyState: 1 }));
  const unitId = environment === "space" ? "ColumbusClass" : "PegasusClass",
    model = G.models[unitId + "__standard"];
  assert(model, unitId);
  const formation = [{ unitId, kitId: "standard", stockId: "stock" }];
  for (let i = 0; i < players; i++)
    engine.join(clients[i], {
      mode: i ? "join" : "create",
      room: "CONTRACT",
      roomMode: "sweep",
      characterFaction: "PMC",
      contactTasks: i===1 && secondContactTasks ? secondContactTasks : contactTasks,
      inventory: { [unitId]: 5 },
      licenses: { [unitId]: true },
      storedUnits: [{ id: "stock", unitId, kitId: "standard", hp: model.hp, en: model.en }],
    });
  const room = engine.rooms.get("CONTRACT");
  const act = (i, action, fields = {}, id) =>
    engine.action(clients[i], {
      id: id || "request-" + ++serial,
      revision: room.revision,
      round: room.game.round,
      phase: room.phase,
      matchId: room.matchId,
      action,
      ...fields,
    });
  act(0, "configure_room", {
    ...room.settings,
    sweepDifficulty: difficulty,
    sweepEnvironment: environment,
    sweepEra: era,
    sweepFaction: faction,
    sweepAlliedFaction: alliedFaction || (faction==='NONE'?'NONE':C.factionsForEra(G,era).find(f=>f!==faction)),
    fogMode: "disabled",
    pilotPolicy: "none",
  });
  if (validateEraRules) {
    for (const invalidFaction of ["EFSF", "ZEON", "OMNI", "ZAFT"])
      assert.throws(() => act(0, "configure_room", { ...room.settings, sweepFaction: invalidFaction }));
    assert.equal(room.settings.sweepFaction, faction);
    for (const invalidFriend of [faction,'OMNI'])
      assert.throws(()=>act(0,'configure_room',{...room.settings,sweepAlliedFaction:invalidFriend}),/我军阵营/);
  }
  for (let i = 1; i < players; i++) act(i, "set_ready", { ready: true, formation });
  act(0, "start_game", { formation });
  for (let i = 0; i < players; i++) act(i, "confirm_formation");
  assert.equal(room.phase, "deployment", errors.join("\n"));
  for (let i = 0; deploy && i < players; i++) {
    act(i, "auto_place_deployment");
    act(i, "confirm_deployment");
  }
  assert.equal(room.phase, deploy ? "idle" : "deployment", errors.join("\n"));
  assert.equal(errors.length, 0);
  const actor = room.game.units.find((u) => u.ownerSeat === 0),
    member = room.seats[0];
  return { engine, room, clients, frames, errors, act, actor, member };
}
function moveTo(G, u, p) {
  u.x = p.x;
  u.y = p.y;
  u.acted = false;
  u.moved = false;
  delete u.plan;
  delete u.pendingMove;
}
function clearEnemies(f) {
  for (const u of f.room.game.units.filter((u) => u.team === 1)) u.hp = 0;
}


test('cargo collection is authoritative, capacity bounded and owner specific',t=>{
 const f=fixture(t,{difficulty:3}),g=f.room.game,actor=f.actor;
 const cap=G.hangars.cargoCapacity(actor);assert(cap>0);assert.equal(cap,G.hangars.of(actor).reduce((n,h)=>n+h.capacity,0)*2);
 const cell=G.cells(actor)[0];g.contract.containers=Array.from({length:cap+2},(_,i)=>({id:'box-'+i,itemId:'cargo-white',x:cell.x,y:cell.y}));
 f.act(0,'contract_collect_cargo',{unitId:actor.id});assert.equal(actor.cargoHold.length,cap);assert.equal(g.contract.containers.length,2);
 assert(actor.cargoHold.every(box=>box.ownerId===f.member.id));
 assert.throws(()=>C.action(f.room,G,{...f.member,seat:2},{action:'contract_discard_cargo',unitId:actor.id,containerId:actor.cargoHold[0].id}));
 g.team=1;C.action(f.room,G,f.member,{action:'contract_discard_cargo',unitId:actor.id,containerId:actor.cargoHold[0].id});assert.equal(actor.cargoHold.length,cap-1);assert.equal(g.contract.containers.length,2);
});
test('new events follow difficulty gates and fleet carriers launch with full hangars',t=>{
 for(const difficulty of [3,4,6]){
  const f=fixture(t,{difficulty}),g=f.room.game;
  console.log('EVENTS',difficulty,g.contract.objectives.map(o=>o.eventKind||o.type));
  assert.equal(g.contract.objectives.length,C.config(difficulty).events);
  assert(g.contract.containers.length>0);
  if(difficulty===3)assert(g.contract.objectives.every(o=>!o.eventKind));
  else assert(g.contract.objectives.some(o=>o.minimumDifficulty===(difficulty>=6?6:4)));
  for(const o of g.contract.objectives.filter(o=>o.carrierCount)){
   assert.equal(o.targets.length,o.carrierCount);
   for(const id of o.targets){const ship=g.units.find(u=>u.id===id);assert(G.modelOf(ship).ship);for(const h of G.hangars.of(ship))assert.equal(G.hangars.used(g,ship,h.id),h.capacity);}
  }
 }
});

test('loot requires extraction, belongs to the collector and persists exactly once',t=>{
 const f=fixture(t,{difficulty:6,players:2}),g=f.room.game,second=f.room.seats[2];
 const ship=g.units.find(u=>G.ownerOf(u)===0),other=g.units.find(u=>G.ownerOf(u)===2);
 g.contract.objectives=[{id:'event-1',status:'completed',moneyBonus:.05,partReward:true,rewardRecovered:true},{id:'event-2',status:'completed',moneyBonus:.1},{id:'event-3',status:'completed',moneyBonus:.15,tokenReward:true,rewardRecovered:true}];
 ship.cargoHold=[{id:'box',itemId:'cargo-red',ownerId:f.member.id}];
 assert.deepEqual(C.lootReward(f.room,G,f.member).itemInventory,{});
 ship.contractExtracted=other.contractExtracted=true;
 const first=C.lootReward(f.room,G,f.member),next=C.lootReward(f.room,G,second);
 assert(Math.abs(first.moneyBonus-.3)<1e-9);assert.equal(next.moneyBonus,first.moneyBonus);
 assert.equal(first.itemInventory['cargo-red'],1);assert.equal(next.itemInventory['cargo-red'],undefined);
 assert.equal(first.itemInventory['0079t1-token'],1);assert.equal(next.itemInventory['0079t1-token'],1);
 for(const loot of [first,next]){assert.equal(Object.values(loot.pluginInventory).reduce((a,b)=>a+b,0),1);assert(Object.keys(loot.pluginInventory).every(id=>require('../shared/unit-plugins.json').find(p=>p.id===id).era==='UC_0079_T2'));}
 assert.deepEqual(C.lootReward(f.room,G,f.member),first);
 C.poll(f.room,G);f.engine.broadcast(f.room);
 const award=f.room.economyAwards.find(a=>a.kind==='result'&&a.memberId===f.member.id);assert(award);assert.deepEqual(award.itemInventory,first.itemInventory);
 assert.equal(award.unitExperience.length,1);
 assert.equal(award.unitExperience[0].stockId,'stock');
 assert.equal(award.unitExperience[0].points,C.reward(f.room,G).experience);
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),storage=new Map();
 const context=vm.createContext({module:{exports:{}},require:require('node:module').createRequire(path.resolve('shared/economy.js')),structuredClone,ART:G.catalog,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
 vm.runInContext(fs.readFileSync('shared/economy.js','utf8'),context);const E=context.module.exports;
 assert(E.creditAward(award));assert.equal(E.snapshot().itemInventory['cargo-red'],1);assert.equal(E.creditAward(award),false);assert.equal(E.snapshot().itemInventory['cargo-red'],1);
 ship.hp=0;assert.equal(C.lootReward(f.room,G,f.member).itemInventory['cargo-red'],undefined);
});
test('event containers drop once, require recovery and can be collected by an MS',t=>{
 const f=fixture(t),g=f.room.game,u=f.actor;
 const o=g.contract.objectives.find(o=>o.tokenReward);assert(o);
 for(const id of o.targets)g.units.find(u=>u.id===id).hp=0;
 C.poll(f.room,G);C.poll(f.room,G);
 const boxes=g.contract.containers.filter(b=>b.objectiveId===o.id);assert.equal(boxes.length,1);
 assert.equal(boxes[0].x,o.x);assert.equal(boxes[0].y,o.y);assert.equal(boxes[0].itemId,'cargo-green');
 u.contractExtracted=true;
 assert.equal(C.lootReward(f.room,G,f.member).itemInventory['0079t1-token'],undefined);
 u.contractExtracted=false;u.model=Object.keys(G.models).find(id=>G.models[id].prefabId==='RGM_79');u.hp=G.modelOf(u).hp;moveTo(G,u,o);
 assert.equal(G.hangars.cargoCapacity(u),0);
 C.action(f.room,G,f.member,{action:'contract_collect_cargo',unitId:u.id});
 assert(o.rewardRecovered);assert.equal(u.cargoHold.length,0);
 assert(!g.contract.containers.some(b=>b.objectiveId===o.id));
 u.contractExtracted=true;assert.equal(C.lootReward(f.room,G,f.member).itemInventory['0079t1-token'],1);
});

test('contract skill kills reach result statistics once without adding kill currency',t=>{
 const f=fixture(t,{difficulty:3}),g=f.room.game,u=f.actor,target=g.units.find(u=>u.team===1&&!u.facility);
 u.model=Object.keys(G.models).find(id=>G.models[id].prefabId==='RX_78_4_Bst');
 Object.assign(u,{x:3,y:8,en:G.modelOf(u).en,hp:G.modelOf(u).hp,acted:false});
 Object.assign(target,{model:'Medea__standard',x:8,y:8,hp:1,shield:0,pilot:null});
 g.units=[u,target];g.contract.objectives=[];g.tiles.forEach(row=>row.fill('rock'));g.seed=1;
 const skill=G.unitSkills(u).find(s=>s.type==='irradiation');assert(skill);
 f.act(0,'skill',{unitId:u.id,skillId:skill.id,x:4,y:8},'kill-once');assert.equal(target.hp,0);
 f.act(0,'skill',{unitId:u.id,skillId:skill.id,x:4,y:8},'kill-once');
 const awards=f.room.economyAwards.filter(a=>a.kind==='kill');assert.equal(awards.length,1);assert.equal(awards[0].targetId,target.id);assert.equal(awards[0].money,0);assert.equal(awards[0].supplies,0);
});
test('reward tiers match the unified ladder and CE omits unavailable part events',()=>{
 assert.equal(C.rewardEra({sweepEra:'UC_0079_T1',sweepDifficulty:5}),'UC_0079_T1');assert.equal(C.rewardEra({sweepEra:'UC_0079_T1',sweepDifficulty:6}),'UC_0079_T2');
 assert(!C.eventKinds({sweepEra:'CE_0071_T1',sweepDifficulty:10}).some(o=>o.partReward));
 assert(!C.eventKinds({sweepEra:'UC_0079_T1',sweepDifficulty:3}).some(o=>o.eventKind));
 assert.equal(C.eventKinds({sweepEra:'UC_0079_T1',sweepDifficulty:4}).filter(o=>o.eventKind).length,3);
 assert.equal(C.eventKinds({sweepEra:'UC_0079_T1',sweepDifficulty:6}).filter(o=>o.eventKind).length,5);
});

for(const [era,faction] of [['UC_0079_T1','EFSF'],['UC_0079_T1','NONE'],['UC_0087_T1','TITANS'],['UC_0087_T1','AEUG'],['UC_0087_T1','NEO_ZEON'],['CE_0071_T1','OMNI'],['CE_0071_T1','ZAFT']])for(const environment of ['ground','space'])test(`new event generation ${era} ${faction} ${environment}`,t=>{
 const f=fixture(t,{difficulty:6,era,faction,environment});
 assert(f.room.game.contract.objectives.some(o=>o.minimumDifficulty===6));
 for(const o of f.room.game.contract.objectives.filter(o=>o.carrierCount)){
  assert.equal(o.targets.length,o.carrierCount);
  for(const id of o.targets){const u=f.room.game.units.find(u=>u.id===id);assert.equal((G.modelOf(u).availableFactions||[G.modelOf(u).faction]).includes(o.enemyFaction||faction),true);}
 }
});
test('transport aircraft and deployed variants can recover cargo through contract actions',t=>{
 const f=fixture(t,{difficulty:3}),g=f.room.game,actor=f.actor;
 for(const id of ['Medea','MedeaKai','FatUncle','FatUncleKai','Medea_DeployState','MedeaKai_DeployState','FatUncle_DeployState','FatUncleKai_DeployState']){
  actor.model=Object.keys(G.models).find(key=>G.models[key].prefabId===id);actor.cargoHold=[];assert(actor.model);const cap=G.hangars.cargoCapacity(actor);assert(cap>0,id);assert.equal(cap,G.hangars.of(actor).reduce((n,h)=>n+h.capacity,0)*2);
  const cell=G.cells(actor)[0];g.contract.containers=[{id:'transport-box',itemId:'cargo-white',x:cell.x,y:cell.y}];f.act(0,'contract_collect_cargo',{unitId:actor.id});assert.equal(actor.cargoHold.length,1,id);
 }
});
