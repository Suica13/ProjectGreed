const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const G = require("../shared/rules.js");
function runtime() {
  const played = [];
  const context = {
    ART: G.catalog,
    Rules: G,
    WeaponAudio: { unlock: () => Promise.resolve(), play: (s) => played.push(s.asset) },
  };
  vm.createContext(context);
  vm.runInContext(
    fs.readFileSync("client/game-audio.js", "utf8") + "\nglobalThis.audio = GameAudio;",
    context,
  );
  return { audio: context.audio, played };
}
const snapshot = (phase, round = 1, team = 0) => ({
  started: phase !== "waiting",
  phase,
  matchId: "match-1",
  connected: [true, true, true, true],
  game: {
    round,
    team,
    units: [
      { id: "a", ownerSeat: 0 },
      { id: "b", ownerSeat: 1 },
      { id: "ally", ownerSeat: 2 },
    ],
  },
});
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("contract extraction and event sounds play once, without replaying completed receipts",async()=>{
 for(const escaped of [true,false]){
  const r=runtime(),initial=snapshot("idle");initial.contract={completed:0};r.audio.receive(initial,0,false);
  const event=structuredClone(initial);event.revision=2;event.game.units.push({id:'event-unit',contractObjectiveId:'event-1',ownerSeat:1});event.contract.completed=1;
  r.audio.receive(event,0,true);r.audio.receive(event,0,true);await flush();
  assert.equal(r.played.filter(k=>k==='presentation/eventSpawnSound').length,1);assert.equal(r.played.filter(k=>k==='presentation/objectiveReadySound').length,1);
  const result=structuredClone(event);result.rewardsSettled=true;Object.assign(result.game.units[0],{hp:escaped?1:0,contractExtracted:escaped});
  r.audio.receive(result,0,true);r.audio.receive(result,0,true);await flush();assert.equal(r.played.filter(k=>k==='presentation/'+(escaped?'extractionSuccessSound':'extractionFailureSound')).length,1);
  r.audio.reset();r.audio.receive(result,0,false);r.audio.receive(result,0,true);await flush();assert.equal(r.played.filter(k=>/extraction.*Sound/.test(k)).length,1);
 }
});

test("game notifications embed OGG or MP3 assets and play once for start and own team turns", async () => {
  for (const key of [
    "gameStartSound",
    "turnSound",
    "underAttackSound",
    "lockonSound",
    "infoSound",
    "selectUnitSound",
    "selectWeaponSound",
    "changeEquipmentSound",
    "buttonSound", "productionSound", "deploymentSound", "researchSound",
  ]) {
    const sound = G.catalog.presentation[key];
    assert.ok(sound.duration > 0);
    const bytes=Buffer.from(G.catalog.sounds[sound.asset].split(",")[1], "base64");
    if(sound.file.endsWith(".ogg")) assert.equal(bytes.subarray(0,4).toString(),"OggS");
    else {assert.match(G.catalog.sounds[sound.asset],/^data:audio\/mpeg;/);assert(bytes.length>100);}
  }
  const r = runtime();
  r.audio.receive(snapshot("waiting"), 0, false);
  r.audio.receive(snapshot("assembly"), 0, true);
  r.audio.receive(snapshot("assembly"), 0, true);
  await flush();
  assert.deepEqual(r.played, []);
  r.audio.receive(snapshot("deployment"), 0, true);
  r.audio.receive(snapshot("idle"), 0, true);
  r.audio.receive(snapshot("idle"), 0, true);
  r.audio.receive(snapshot("idle", 2, 1), 0, true);
  r.audio.receive(snapshot("idle", 3, 0), 0, true);
  await flush();
  assert.deepEqual(r.played, [
    "presentation/gameStartSound",
    "presentation/turnSound",
    "presentation/turnSound",
  ]);
});

test("attack cues follow owner seats, deduplicate snapshots, ignore spectators, and do not replay on reconnect", async () => {
  for (const [seat, expected] of [
    [0, null],
    [1, "presentation/underAttackSound"],
    [2, null],
    [null, null],
  ]) {
    const r = runtime();
    r.audio.receive(snapshot("idle"), seat, false);
    const attack = snapshot("reaction");
    attack.lastEvent = { type: "attack", id: "attack-1", attacker: "a", target: "b" };
    r.audio.receive(attack, seat, true);
    r.audio.receive(attack, seat, true);
    r.audio.receive(attack, seat, false);
    r.audio.receive(attack, seat, true);
    await flush();
    assert.deepEqual(r.played, expected ? [expected] : []);
  }
  const r = runtime();
  r.audio.receive(snapshot("waiting"), 0, false);
  r.audio.receive(snapshot("assembly"), 0, true);
  r.audio.receive(snapshot("deployment"), 0, true);
  r.audio.reset();
  await flush();
  assert.deepEqual(r.played, []);
});

test("parallel response snapshots notify each owner once regardless of another player's confirmation", async () => {
  for (const seat of [0, 1, 2, 3]) {
    const r = runtime(),
      idle = snapshot("idle"),
      reaction = snapshot("reaction");
    idle.game.units.push({ id: "other", ownerSeat: 3 });
    reaction.game.units = idle.game.units;
    const requests = [
      { id: "r1", attacker: "a", target: "b" },
      { id: "r3", attacker: "ally", target: "other" },
    ];
    reaction.reactions = requests;
    reaction.pending = requests[seat === 3 ? 1 : 0];
    reaction.lastEvent = { type: "attack", ...requests[0] };
    r.audio.receive(idle, seat, false);
    r.audio.receive(reaction, seat, true);
    r.audio.receive(reaction, seat, true);
    r.audio.receive({ ...reaction, reactions: [requests[1]], pending: requests[1] }, seat, true);
    await flush();
    assert.deepEqual(r.played, seat % 2 ? ["presentation/underAttackSound"] : []);
  }
});

test("Lockon plays when a local attack target is planned, before ending the turn, and never repeats from response snapshots", async () => {
  for (const seat of [0, 1, 2, null]) {
    const r = runtime(),
      idle = snapshot("idle");
    r.audio.receive(idle, seat, false);
    const plan = {
      ...idle,
      lastEvent: { type: "plan_attack", id: "plan-1", attacker: "a", target: "b" },
    };
    r.audio.receive(plan, seat, true);
    r.audio.receive(plan, seat, true);
    await flush();
    assert.deepEqual(r.played, seat === 0 ? ["presentation/lockonSound"] : []);
    r.audio.receive(
      {
        ...snapshot("reaction"),
        lastEvent: { type: "attack", id: "response-1", attacker: "a", target: "b" },
      },
      seat,
      true,
    );
    await flush();
    assert.equal(
      r.played.filter((key) => key === "presentation/lockonSound").length,
      seat === 0 ? 1 : 0,
    );
    r.audio.receive({ ...plan, lastEvent: { ...plan.lastEvent, id: "plan-2" } }, seat, true);
    await flush();
    assert.equal(
      r.played.filter((key) => key === "presentation/lockonSound").length,
      seat === 0 ? 2 : 0,
    );
  }
});


test("MS selection replaces generic audio and tank/hover movement uses distinct assets", async () => {
  const {audio,played}=runtime();
  const model=id=>Object.values(G.models).find(m=>m.prefabId===id);
  audio.selectUnit(model("RGM_79"));audio.selectUnit(model("MS_06E"));audio.selectUnit(model("Type61"));
  for(const id of ["Type61","Type74","MS_09"]){
    const m=Object.entries(G.models).find(([key,m])=>m.prefabId===id);
    audio.moveUnit({model:m[0]});
  }
  await flush();
  assert.deepEqual(played,["presentation/selectEfsfMsSound","presentation/selectZeonMsSound","presentation/selectUnitSound",
    "presentation/tankMoveSound","presentation/moveSound","presentation/moveSound"]);
});
test("multiple new radar contacts emit one cue; duplicate snapshots, reconnect and seat changes do not replay it", async () => {
  const {audio,played}=runtime();
  const state=(revision,ids)=>{const s=snapshot("idle");s.revision=revision;s.game.units.forEach(u=>u.team=G.seatTeam(u.ownerSeat));
    s.game.intel={team:0,detectedIds:["a",...ids]};return s;};
  audio.receive(state(1,[]),0,false);
  audio.receive(state(2,["b","x","y"]),0,true);
  audio.receive(state(2,["b","x","y"]),0,true);
  await flush();assert.deepEqual(played,["presentation/detectedSound"]);
  audio.receive(state(3,["b","x","y","z"]),0,false);
  audio.receive(state(3,["b","x","y","z"]),0,true);
  audio.receive(state(4,["b","x","y","z","q"]),2,true);
  await flush();assert.equal(played.length,1);
  audio.receive(state(5,[]),2,true);audio.receive(state(6,["b"]),2,true);
  await flush();assert.equal(played.length,2);
});


test("acknowledged production, deployment and research use native operation sounds", async () => {
  const { audio, played } = runtime();
  for (const action of ["campaign_produce", "campaign_research", "deploy", "confirm_deployment", "cancel_move"])
    audio.actionAccepted(action);
  await flush();
  assert.deepEqual(played, ["presentation/productionSound", "presentation/researchSound", "presentation/selectUnitSound", "presentation/deploymentSound"]);
});

test("accepted deployment placement uses the selected unit's faction cue", async () => {
  const { audio, played } = runtime();
  audio.actionAccepted("deploy", { model: "RGM_79__machine_gun" });
  audio.actionAccepted("deploy", { model: "MS_06F__machine_gun" });
  await flush();
  assert.deepEqual(played, ["presentation/selectEfsfMsSound", "presentation/selectZeonMsSound"]);
});
