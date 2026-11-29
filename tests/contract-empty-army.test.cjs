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
  const unitId = environment === "space" ? "ColumbusClass" : "Medea",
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



for(const difficulty of [1,8])test('destroyed NPC cannot starve surviving NPCs at N'+difficulty,async t=>{
 const f=fixture(t,{difficulty,aiDelayMs:0}),{room,act}=f;
 f.actor.hp=100000000;
 const enemies=room.game.units.filter(u=>u.contractEnemy),survivor=enemies[0],corpse=enemies[1];
 for(const u of room.game.units)if(u.contractAlly || u.contractEnemy && u!==survivor)u.hp=0;
 corpse.pendingMove={seat:corpse.ownerSeat,from:{x:corpse.x,y:corpse.y},to:{x:corpse.x,y:corpse.y}};
 act(0,'end_turn');const round=room.game.round;assert.equal(room.game.team,1);
 const deadline=Date.now()+12000;while(room.game.round===round&&Date.now()<deadline){
  if(room.phase==='reaction' && room.pending)act(0,'respond',{reactionId:room.pending.id,response:'defend'});
  if(room.phase==='playback' && room.playback?.members.includes(f.member.id))act(0,'playback_ready',{batchId:room.playback.id});
  await new Promise(r=>setTimeout(r,20));
 }
 assert(room.game.round>round,JSON.stringify({phase:room.phase,team:room.game.team,done:room.turnDone,errors:f.errors}));
});

test('empty allied and enemy armies advance but a living player still must finish plans',async t=>{
 const f=fixture(t,{difficulty:1,aiDelayMs:0}),{room,act,actor}=f;
 for(const u of room.game.units)if(u.contractAlly || u.contractEnemy)u.hp=0;
 const round=room.game.round;
 await new Promise(r=>setTimeout(r,1500));assert.equal(room.game.round,round);
 actor.pendingMove={seat:0};assert.throws(()=>act(0,'end_turn'));delete actor.pendingMove;
 act(0,'end_turn');
 const deadline=Date.now()+7000;while(room.game.round<round+2&&Date.now()<deadline)await new Promise(r=>setTimeout(r,20));
 assert.equal(room.game.round,round+2);assert.equal(room.game.team,0);
});

for(const pending of [false,true])test('no-allies round 36 skips wiped EFSF after Zeon finished; stale move '+pending,async t=>{
 const f=fixture(t,{difficulty:8,faction:'NONE',aiDelayMs:0}),{room,act}=f,g=room.game;
 assert(g.contract.noAllies);
 const federal=g.units.filter(u=>u.contractFaction==='EFSF'),zeon=g.units.filter(u=>u.contractFaction==='ZEON');
 assert(federal.length && zeon.length);
 g.round=35;act(0,'end_turn');assert.equal(g.round,36);
 for(const u of federal){u.hp=0;if(pending)u.pendingMove={seat:G.ownerOf(u)};}
 for(const u of zeon){u.acted=true;u.moved=true;delete u.plan;}
 act(0,'sync');
 const deadline=Date.now()+7000;while(g.round===36&&Date.now()<deadline)await new Promise(r=>setTimeout(r,20));
 assert.equal(g.round,37);assert.equal(g.team,0);assert.equal(room.phase,'idle');assert.deepEqual(f.errors,[]);
});
