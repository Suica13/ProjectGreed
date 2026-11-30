const test = require("node:test"),
  assert = require("node:assert/strict");
const G = require("../shared/rules"),
  C = require("../shared/contract-mode"),
  { createRoomEngine } = require("../shared/room-engine");
function fixture(t, { filterVariant, difficulty = 6, environment = "ground", seed = 1936384585, players = 1, era = "UC_0079_T1", faction = "ZEON", alliedFaction, validateEraRules = false, contactTasks = [], secondContactTasks = null, aiDelayMs = 999999, roomReturnMs = 999999, deploy = true } = {}) {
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
  const filtered={unitId:'RGM_89',kitId:'kit_0',stockId:'filtered',preload:{carrierIndex:0,hangarId:model.hangars[0].id},
    ...(filterVariant==='plugin'?{plugins:['cognitive_filter']}:{unitGrowth:{level:6,experience:0,trait:null,elite:'cognitive_filter'}})};
  formation.push(filtered);
  for (let i = 0; i < players; i++)
    engine.join(clients[i], {
      mode: i ? "join" : "create",
      room: "CONTRACT",
      roomMode: "sweep",
      characterFaction: "PMC",
      contactTasks: i===1 && secondContactTasks ? secondContactTasks : contactTasks,
      inventory: { [unitId]: 5, RGM_89:1 },
      licenses: { [unitId]: true, RGM_89:true },
      storedUnits: [{ id: "stock", unitId, kitId: "standard", hp: model.hp, en: model.en },{...filtered,id:"filtered",hp:G.models.RGM_89__kit_0.hp,en:G.models.RGM_89__kit_0.en}],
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



for(const filterVariant of ['plugin','elite'])test(`contract final confirmation and deployment with cognitive filter ${filterVariant}`,t=>{
 const f=fixture(t,{difficulty:3,filterVariant,deploy:false});
 assert.equal(f.room.phase,'deployment');
 const unit=f.room.game.units.find(u=>G.models[u.model].prefabId==='RGM_89');assert(unit);
 const m=G.modelOf(unit);assert(m.pluginEraBypass || m.growthElite==='cognitive_filter');
});
