const test = require("node:test"),
  assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto"),
  WebSocket = require("ws");
const { createServer } = require("../server");
const version = require("../project.json").version;
const G = require("../shared/rules");
for (const presetId of [null,"0079T1-cost-1500","0079T2-cost-7500"]) test("network PMC players receive one authoritative battlefield result / "+(presetId || "custom"), async (t) => {
  const app = createServer({ port: 0, host: "127.0.0.1", aiDelayMs: 999999 });
  const address = await app.listen(),
    sockets = [];
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    await app.close();
  });
  async function client(mode) {
    const ws = new WebSocket("ws://127.0.0.1:" + address.port + "/ws");
    sockets.push(ws);
    const frames = [],
      listeners = new Set();
    let state = null;
    ws.on("message", (raw) => {
      const frame = JSON.parse(raw);
      frames.push(frame);
      if (frame.type === "state") state = frame;
      for (const notify of listeners) notify();
    });
    const wait = (predicate, from = 0) =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          listeners.delete(run);
          reject(Error("battlefield frame timeout: " + JSON.stringify(frames.at(-1))));
        }, 5000);
        const run = () => {
          const frame = frames.slice(from).find(predicate);
          if (frame) {
            clearTimeout(timeout);
            listeners.delete(run);
            resolve(frame);
          }
        };
        listeners.add(run);
        run();
      });
    await new Promise((resolve, reject) => {
      ws.once("open", resolve);
      ws.once("error", reject);
    });
    ws.send(
      JSON.stringify({
        type: "hello",
        version,
        mode,
        room: "BFNETWORK",
        roomMode: "battlefield",
        characterFaction: "PMC",
        licenses: { Medea: true },
        inventory: {Medea:5},
        kits: {},
      }),
    );
    await wait((frame) => frame.type === "joined");
    await wait((frame) => frame.type === "state");
    return {
      get state() {
        return state;
      },
      frames,
      async act(action, fields = {}) {
        const id = randomUUID(),
          from = frames.length;
        // Read the server revision in this harness so independent human acknowledgements do not race.
        const room = app.rooms.get("BFNETWORK");
        ws.send(
          JSON.stringify({
            type: "action",
            id,
            revision: room.revision,
            round: room.game.round,
            matchId: room.matchId,
            phase: room.phase,
            action,
            ...fields,
          }),
        );
        return wait(
          (frame) =>
            (frame.type === "state" && frame.ack === id) ||
            (frame.type === "error" && frame.id === id),
          from,
        );
      },
    };
  }
  const host = await client("create"),
    guest = await client("join");
  assert.equal(host.state.you.seat, 2);
  assert.equal(guest.state.you.seat, 3);
  assert.equal((await host.act("remove_ai", { seat: 1 })).type, "error");
  if (presetId) {
    const patch = G.battlefieldMode.presetSettings(presetId,host.state.settings.battlefieldTeams,G.eras);
    const configured = await host.act("configure_room",{...host.state.settings,...patch});
    assert.equal(configured.type,"state");
    assert.equal(G.battlefieldMode.roomPreset(configured.settings).id,G.normalizeEra(patch.battlefieldEra)+"-cost-"+patch.costLimit);
    assert.equal(configured.settings.battlefieldEra, G.normalizeEra(patch.battlefieldEra));
    assert.equal((await host.act("configure_room",{...configured.settings,costLimit:patch.costLimit+25})).type,"error");
    const custom = await host.act("configure_room",{...configured.settings,battlefieldEra:"custom",costLimit:patch.costLimit+25});
    assert.equal(custom.type,"error");
    assert.equal((await host.act("configure_room",configured.settings)).type,"state");
    assert.equal((await guest.act("configure_room",{...configured.settings,costLimit:1})).type,"error");
  }
  const formation = [{ unitId: "Medea", kitId: "standard" }];
  assert.equal((await guest.act("set_ready", { ready: true, formation })).type, "state");
  assert.equal((await host.act("start_game", { formation })).phase, "assembly");
  await host.act("confirm_formation");
  assert.equal((await guest.act("confirm_formation")).phase, "deployment");
  await host.act("confirm_deployment");
  assert.equal((await guest.act("confirm_deployment")).phase, "idle");
  const room = app.rooms.get("BFNETWORK");
  assert.equal(room.seats[0].bot, true);
  assert.equal(room.seats[1].bot, true);
  assert.equal(Object.keys(room.stockReservations).length, 2);
  for (const unit of room.game.units.filter(unit => unit.ownerSeat >= 2)) unit.hp = 0;
  const escapeSurvives = presetId === "0079T2-cost-7500";
  if (escapeSurvives) {
    const original = room.game.units.find(u => u.ownerSeat === 2);
    room.game.units.push({...structuredClone(original), id: original.id + "-escape", hp: 100});
  }
  const expectedLossCount = escapeSurvives ? 1 : 2;

  G.battlefieldMode.sync(G, room.game);
  assert.deepEqual((await host.act("sync")).game.battlefield.reserves, []);
  assert.equal(room.economyAwards.filter(a => a.kind === "loss").length, 0);
  assert.equal((await host.act("battlefield_deploy", { reserveId: "legacy", siteId: "base:base-A" })).type, "error");
  room.game.round += 20; G.battlefieldMode.advance(G, room.game);
  assert.equal(room.game.units.some(u => u.id.startsWith("pmc-airdrop-")), false);
  const bases = room.game.units.filter(unit => unit.team === 1 && unit.facility?.type === "base");
  for (const base of bases.slice(0,2)) base.hp = 0;
  assert.equal((await host.act("sync")).game.winner, null);
  bases[2].hp = 0;
  const result = await host.act("end_turn");
  assert.equal(result.phase, "finished");
  assert.equal(result.game.winner, 0);
  assert.equal(room.economyAwards.filter(a => a.kind === "loss").length, expectedLossCount);
  assert.equal(result.economyAwards.find(a => a.kind === "result").losses.Medea || 0, escapeSurvives ? 0 : 1);
  assert.equal(room.seats[2].inventory.Medea, escapeSurvives ? 5 : 4);
  assert.equal(result.game.seed, undefined);
  assert.equal(result.game.partSeed, undefined);
  assert.equal(room.economyAwards.filter(award => award.kind === "result").length, 2);
  for (const award of room.economyAwards.filter(award=>award.kind === "result")) {
    const player=room.members.get(award.memberId);
    const expected=G.battlefieldMode.baseReward(room.settings,G.seatTeam(player.seat));
    const E=require("../shared/battle-economy.js"), bonus=E.settlementMultipliers(app.activities.rewardMultipliers());
    assert.equal(award.money,E.roundReward(expected.money*bonus.money));assert.equal(award.supplies,E.roundReward(expected.supplies*bonus.supplies));
  }
  assert.deepEqual(room.techAwards, []);
  const again = await host.act("sync");
  assert.deepEqual(again.game.battlefield.strength, result.game.battlefield.strength);
  assert.equal(room.economyAwards.filter(a => a.kind === "loss").length, expectedLossCount);
});
