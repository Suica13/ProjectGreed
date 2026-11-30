const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { createActivityService } = require("../tools/server-activities.cjs"),
  G = require("../shared/rules.js");
const identity = () => ({
  id: crypto.randomUUID(),
  secret: crypto.randomBytes(32).toString("hex"),
});
function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "greed-mail-")),
    storePath = path.join(directory, "mail.json"),
    frames = new Map();
  let time = 1000;
  const options = {
    rules: G,
    storePath,
    now: () => time,
    send: (ws, msg) => {
      if (!frames.has(ws)) frames.set(ws, []);
      frames.get(ws).push(msg);
    },
  };
  let service = createActivityService(options);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return {
    frames,
    options,
    get service() {
      return service;
    },
    restart: () => (service = createActivityService(options)),
    time: (value) => (time = value),
  };
}
const activity = (mode, extra = {}) => ({
  title: "活动",
  text: "内容",
  mode,
  rewards: { money: 10, supplies: 20, licenses: { Type61: true }, unlockUnits: ["RGM_79_G"] },
  ...extra,
});

test("rental activity rewards validate uses and presets, survive restart and retry with an identical receipt", t => {
  const f=fixture(t),ws={},profile=identity();f.service.identify(ws,profile);
  const event=f.service.publish(activity('online_now',{rewards:{rentals:[{unitId:'RGM_79',count:2,uses:3,plugins:['frame']}]}}));
  const mail=f.frames.get(ws).at(-1).mail.find(m=>m.activityId===event.id);
  assert.equal(mail.rewards.rentals[0].uses,3);assert.equal(mail.rewards.rentals[0].kitId,require('../shared/production-catalog.json').defaultKits.RGM_79);
  f.service.receive(ws,{type:'activity_claim',mailId:mail.id});const award=f.frames.get(ws).at(-1).award;
  f.restart();const reconnect={};f.service.identify(reconnect,profile);f.service.receive(reconnect,{type:'activity_claim',mailId:mail.id});
  assert.deepEqual(f.frames.get(reconnect).at(-1).award,award);
  for(const rental of [{unitId:'RGM_79',count:1,uses:0},{unitId:'missing',count:1,uses:3},{unitId:'RGM_79',count:1,uses:3,plugins:['frame','frame']}])
    assert.throws(()=>f.service.publish(activity('online_now',{rewards:{rentals:[rental]}})));
});

test("legacy activity storage converts quantities once without losing claims or duplicating mail", (t) => {
  const f = fixture(t), profile = identity(), ws = {};
  f.service.identify(ws, profile);
  const mail = f.frames.get(ws).at(-1).mail[0];
  f.service.receive(ws, {type:"activity_claim", mailId:mail.id});
  f.service.receive(ws, {type:"activity_ack", mailId:mail.id});
  const old = JSON.parse(fs.readFileSync(f.options.storePath, "utf8"));
  old.schemaVersion = 1;
  for (const item of [...old.activities, ...Object.values(old.players).flatMap(p => p.mail)]) {
    item.rewards.inventory = Object.fromEntries(Object.keys(item.rewards.licenses).map(id => [id, 3]));
    delete item.rewards.licenses;
  }
  const beforeCount = old.players[profile.id].mail.length;
  fs.writeFileSync(f.options.storePath, JSON.stringify(old));
  f.restart();
  const migrated = JSON.parse(fs.readFileSync(f.options.storePath,"utf8"));
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.players[profile.id].mail.length,beforeCount);
  const accepted = migrated.players[profile.id].mail.find(item => item.id === mail.id);
  assert.equal(accepted.confirmedAt,1000);
  assert.deepEqual(accepted.rewards.licenses,{RGM_79_G:true,MS_09:true});
  assert.equal(accepted.rewards.inventory,undefined);
  const reconnect = {};
  f.service.identify(reconnect,profile);
  assert.equal(f.frames.get(reconnect).at(-1).mail.length,beforeCount);
});
test("welcome is durable, private, authenticated and accepted once, including interrupted delivery", (t) => {
  const f = fixture(t),
    id = identity(),
    ws = {},
    other = {},
    otherId = identity();
  f.service.identify(ws, id, "First");
  f.service.identify(other, otherId, "Other");
  let mail = f.frames.get(ws).at(-1).mail[0];
  assert.deepEqual(mail.rewards.licenses, { RGM_79_G: true, MS_09: true });
  assert.equal(mail.rewards.money, 5000);
  assert(!JSON.stringify(f.frames.get(ws)).includes(id.secret));
  assert.throws(() => f.service.identify({}, { ...id, secret: "0".repeat(64) }), /验证失败/);
  assert.throws(
    () => f.service.receive(other, { type: "activity_claim", mailId: mail.id }),
    /不属于/,
  );
  f.service.receive(ws, { type: "activity_claim", mailId: mail.id });
  const award = f.frames.get(ws).at(-1).award;
  f.service.disconnect(ws);
  f.restart();
  const reconnect = {};
  f.service.identify(reconnect, id);
  mail = f.frames.get(reconnect).at(-1).mail[0];
  assert.equal(mail.claimedAt, 1000);
  assert.equal(mail.confirmedAt, null);
  f.service.receive(reconnect, { type: "activity_claim", mailId: mail.id });
  assert.deepEqual(f.frames.get(reconnect).at(-1).award, award);
  f.service.receive(reconnect, { type: "activity_ack", mailId: mail.id });
  assert.equal(f.frames.get(reconnect).at(-1).mail[0].confirmedAt, 1000);
  f.service.receive(reconnect, { type: "activity_claim", mailId: mail.id });
  assert.equal(f.frames.get(reconnect).at(-1).type, "activity_mailbox");
  f.restart();
  const again = {};
  f.service.identify(again, id);
  assert.equal(f.frames.get(again).at(-1).mail.length, 3);
  assert.equal(f.frames.get(again).at(-1).mail[0].confirmedAt, 1000);
});
test("login, all known, online now and time window target the intended players", (t) => {
  const f = fixture(t),
    a = identity(),
    b = identity(),
    c = identity(),
    one = {},
    two = {};
  f.service.identify(one, a);
  f.service.identify(two, b);
  f.service.disconnect(two);
  const all = f.service.publish(activity("all_known")),
    online = f.service.publish(activity("online_now")),
    login = f.service.publish(activity("next_login"));
  const snapshot = () => f.service.adminSnapshot();
  const delivered = (id) => snapshot().activities.find((item) => item.id === id).delivered;
  assert.equal(delivered(all.id), 2);
  assert.equal(delivered(online.id), 1);
  assert.equal(delivered(login.id), 0);
  const third = {};
  f.service.identify(third, c);
  assert.equal(delivered(login.id), 1);
  assert.equal(delivered(all.id), 2);
  f.service.identify(two, b);
  assert.equal(delivered(login.id), 2);
  assert.equal(delivered(online.id), 1);
  const timed = f.service.publish(
    activity("online_window", {
      startsAt: new Date(2000).toISOString(),
      endsAt: new Date(3000).toISOString(),
    }),
  );
  f.service.disconnect(third);
  f.time(1999);
  f.service.tick();
  assert.equal(delivered(timed.id), 0);
  f.time(2000);
  f.service.tick();
  assert.equal(delivered(timed.id), 2);
  f.service.tick();
  assert.equal(delivered(timed.id), 2);
  f.time(3000);
  f.service.identify(third, c);
  assert.equal(delivered(timed.id), 2);
  f.service.toggle(login.id, false);
  f.service.identify(one, a);
  assert.equal(delivered(login.id), 2);
});
test("bad rewards, expired windows and unrequested acknowledgements are rejected", (t) => {
  const f = fixture(t),
    ws = {};
  f.service.identify(ws, identity());
  const mail = f.frames.get(ws).at(-1).mail[0];
  assert.throws(() => f.service.receive(ws, { type: "activity_ack", mailId: mail.id }));
  assert.throws(() => f.service.publish(activity("all_known", { rewards: { money: -1 } })));
  assert.throws(() =>
    f.service.publish(activity("all_known", { rewards: { licenses: { not_a_unit: true } } })),
  );
  assert.throws(() =>
    f.service.publish(
      activity("online_window", {
        startsAt: new Date(500).toISOString(),
        endsAt: new Date(900).toISOString(),
      }),
    ),
  );
});

test("editing current activity copy updates existing mail without changing rewards or claims", (t) => {
  const f = fixture(t),
    ws = {},
    profile = identity();
  f.service.identify(ws, profile);
  const mail = f.frames.get(ws).at(-1).mail[0];
  f.service.receive(ws, { type: "activity_claim", mailId: mail.id });
  f.service.receive(ws, { type: "activity_ack", mailId: mail.id });
  f.service.updateCopy("first-server-visit", "新的欢迎件名", "修改过的正文");
  const updated = f.frames.get(ws).at(-1).mail[0];
  assert.equal(updated.title, "新的欢迎件名");
  assert.equal(updated.text, "修改过的正文");
  assert.deepEqual(updated.rewards, mail.rewards);
  assert.equal(updated.confirmedAt, 1000);
  assert.equal(updated.id, mail.id);
  f.restart();
  const next = {};
  f.service.identify(next, profile);
  assert.equal(f.frames.get(next).at(-1).mail[0].title, "新的欢迎件名");
  assert.equal(f.frames.get(next).at(-1).mail.length, 3);
});

const localTime = (day, hour = 6, minute = 0) => new Date(2026, 9, day, hour, minute).getTime();
test("daily and weekly defaults reset at server-local 06:00, not after 24 hours, and survive restart", (t) => {
  const f = fixture(t),
    ws = {},
    profile = identity();
  f.time(localTime(25, 23));
  f.service.identify(ws, profile);
  const mails = (id) =>
    f.frames
      .get(ws)
      .at(-1)
      .mail.filter((mail) => mail.activityId === id);
  assert.deepEqual(mails("default-daily-login")[0].rewards, {
    money: 2500,
    supplies: 5000,
    licenses: { RX_79_G: true, MS_14A: true },
    unlockUnits: [],
  });
  assert.deepEqual(mails("default-weekly-login")[0].rewards, {
    money: 5000,
    supplies: 10000,
    licenses: {},
    unlockUnits: [],
  });
  f.time(localTime(26, 5, 59));
  f.service.identify(ws, profile);
  assert.equal(mails("default-daily-login").length, 1);
  assert.equal(mails("default-weekly-login").length, 1);
  f.time(localTime(26)); // Monday 06:00, only seven hours since first login.
  f.service.tick();
  assert.equal(mails("default-daily-login").length, 2);
  assert.equal(mails("default-weekly-login").length, 2);
  f.service.tick();
  f.restart();
  f.service.identify(ws, profile);
  assert.equal(mails("default-daily-login").length, 2);
  f.time(localTime(27, 5, 59));
  f.service.identify(ws, profile);
  assert.equal(mails("default-daily-login").length, 2);
  f.time(localTime(27));
  f.service.tick();
  assert.equal(mails("default-daily-login").length, 3);
  assert.equal(mails("default-weekly-login").length, 2);
});

test("cumulative login counts distinct nonconsecutive login days only during its period", (t) => {
  const f = fixture(t),
    ws = {},
    profile = identity();
  f.time(localTime(26, 5, 59));
  const value = activity("cumulative_login", {
    loginDays: 2,
    startsAt: new Date(localTime(26)).toISOString(),
    endsAt: new Date(localTime(30)).toISOString(),
  });
  const event = f.service.publish(value);
  f.service.identify(ws, profile);
  const count = () =>
    f.frames
      .get(ws)
      .at(-1)
      .mail.filter((mail) => mail.activityId === event.id).length;
  assert.equal(count(), 0);
  f.time(localTime(26));
  f.service.tick();
  f.service.identify(ws, profile);
  f.service.identify({}, profile);
  assert.equal(count(), 0);
  f.time(localTime(27, 5, 59));
  f.service.tick();
  assert.equal(count(), 0);
  f.service.disconnect(ws); // Remove the second connection too by restarting.
  f.restart();
  f.time(localTime(28));
  f.service.identify(ws, profile);
  assert.equal(count(), 1);
  f.service.receive(ws, {
    type: "activity_claim",
    mailId: f.frames
      .get(ws)
      .at(-1)
      .mail.find((mail) => mail.activityId === event.id).id,
  });
  f.time(localTime(29));
  f.service.identify(ws, profile);
  assert.equal(count(), 1);
});

test("period edits preserve receipts and gate subsequent login rewards; defaults install once", (t) => {
  const f = fixture(t),
    ws = {},
    profile = identity();
  f.time(localTime(26));
  f.service.identify(ws, profile);
  const before = f.frames
    .get(ws)
    .at(-1)
    .mail.find((mail) => mail.activityId === "default-daily-login");
  f.service.receive(ws, { type: "activity_claim", mailId: before.id });
  f.service.receive(ws, { type: "activity_ack", mailId: before.id });
  const settings = {
    startsAt: new Date(localTime(28)).toISOString(),
    endsAt: new Date(localTime(29)).toISOString(),
  };
  f.service.updateCopy("default-daily-login", "每日新文案", "新正文", settings);
  f.time(localTime(27));
  f.service.identify(ws, profile);
  let mail = f.frames
    .get(ws)
    .at(-1)
    .mail.filter((mail) => mail.activityId === "default-daily-login");
  assert.equal(mail.length, 1);
  assert.equal(mail[0].confirmedAt, localTime(26));
  f.time(localTime(28));
  f.service.tick();
  assert.equal(
    f.frames
      .get(ws)
      .at(-1)
      .mail.filter((mail) => mail.activityId === "default-daily-login").length,
    2,
  );
  f.time(localTime(29));
  f.service.identify(ws, profile);
  assert.equal(
    f.frames
      .get(ws)
      .at(-1)
      .mail.filter((mail) => mail.activityId === "default-daily-login").length,
    2,
  );
  f.service.toggle("default-weekly-login", false);
  f.restart();
  assert.equal(
    f.service
      .adminSnapshot()
      .activities.filter((activity) => activity.id === "default-weekly-login").length,
    1,
  );
  assert.equal(
    f.service.adminSnapshot().activities.find((activity) => activity.id === "default-weekly-login")
      .enabled,
    false,
  );
  assert.throws(() =>
    f.service.updateCopy("default-daily-login", "test", "text", {
      startsAt: settings.endsAt,
      endsAt: settings.startsAt,
    }),
  );
});

test("default limited battle bonus, separate multipliers, overlap, edits and server restart", (t) => {
  const f = fixture(t);
  const event = f.service
    .adminSnapshot()
    .activities.find((a) => a.id === "default-super-coal-20261028");
  assert.equal(event.title, "超级煤球真理部");
  assert.equal(event.text, "谨防非法广播");
  assert.equal(event.startsAt, new Date(2026, 9, 28).getTime());
  assert.equal(event.endsAt, new Date(2026, 10, 2).getTime());
  const base = { experience: 1, money: 1, supplies: 1, technology: 1 };
  f.time(event.startsAt - 1);
  assert.deepEqual(f.service.rewardMultipliers(), base);
  f.time(event.startsAt);
  assert.deepEqual(f.service.rewardMultipliers(), {
    experience: 2,
    money: 2,
    supplies: 2,
    technology: 2,
  });
  const ws = {},
    profile = identity();
  f.service.identify(ws, profile);
  const mail = f.frames
    .get(ws)
    .at(-1)
    .mail.find((mail) => mail.activityId === event.id);
  assert.deepEqual(mail.multipliers, event.multipliers);
  const added = f.service.publish(
    activity("battle_bonus", {
      startsAt: new Date(event.startsAt).toISOString(),
      endsAt: new Date(event.endsAt).toISOString(),
      multipliers: { experience: 3, money: 1, supplies: 4, technology: 5 },
    }),
  );
  assert.deepEqual(f.service.rewardMultipliers(), {
    experience: 3,
    money: 2,
    supplies: 4,
    technology: 5,
  });
  assert.deepEqual(added.rewards, {
    money: 0,
    supplies: 0,
    licenses: {},
    unlockUnits: [],
    unlockAces: [],
  });
  f.service.toggle(added.id, false);
  assert.equal(f.service.rewardMultipliers().experience, 2);
  f.service.updateCopy(event.id, event.title, event.text, {
    multipliers: { experience: 4, money: 3, supplies: 2, technology: 1 },
  });
  f.restart();
  assert.deepEqual(f.service.rewardMultipliers(), {
    experience: 4,
    money: 3,
    supplies: 2,
    technology: 1,
  });
  f.time(event.endsAt);
  assert.deepEqual(f.service.rewardMultipliers(), base);
  assert.throws(() =>
    f.service.publish(activity("battle_bonus", { multipliers: { experience: 2 } })),
  ); // period required
  assert.throws(() =>
    f.service.updateCopy(event.id, event.title, event.text, { multipliers: { money: -1 } }),
  );
});

test("persistent activity listings survive no-mail periods, claims, reconnects and restart", (t) => {
  const f = fixture(t),
    ws = {},
    profile = identity();
  f.time(localTime(26));
  f.service.identify(ws, profile);
  const listing = () => f.frames.get(ws).at(-1).activities;
  const bonus = listing().find((a) => a.mode === "battle_bonus");
  assert(bonus);
  assert.equal(bonus.status, "upcoming");
  assert(
    !f.frames
      .get(ws)
      .at(-1)
      .mail.some((m) => m.activityId === bonus.id),
  );
  const daily = f.frames
    .get(ws)
    .at(-1)
    .mail.find((m) => m.activityId === "default-daily-login");
  f.service.receive(ws, { type: "activity_claim", mailId: daily.id });
  f.service.receive(ws, { type: "activity_ack", mailId: daily.id });
  f.service.disconnect(ws);
  f.restart();
  f.service.identify(ws, profile);
  assert(listing().some((a) => a.id === "default-daily-login"));
  assert.equal(
    f.frames
      .get(ws)
      .at(-1)
      .mail.find((m) => m.id === daily.id).confirmedAt,
    localTime(26),
  );
  f.time(new Date(2026, 10, 3, 6).getTime());
  f.service.identify(ws, profile);
  assert.equal(listing().find((a) => a.id === bonus.id).status, "ended");
  f.service.toggle("default-weekly-login", false);
  assert.equal(listing().find((a) => a.id === "default-weekly-login").status, "paused");
  assert(listing().every((a) => a.secretHash === undefined));
  const old = f.frames
    .get(ws)
    .at(-1)
    .mail.find((m) => m.id === daily.id);
  assert.equal(old.confirmedAt, localTime(26));
});

test("deletion cancels unclaimed mail and bonuses, preserves in-flight receipts and never reinstalls defaults", (t) => {
  const f = fixture(t),
    a = identity(),
    b = identity(),
    wa = {},
    wb = {};
  f.service.identify(wa, a);
  f.service.identify(wb, b);
  const mail = f.frames
    .get(wa)
    .at(-1)
    .mail.find((m) => m.activityId === "first-server-visit");
  f.service.receive(wa, { type: "activity_claim", mailId: mail.id });
  const award = f.frames.get(wa).at(-1).award;
  const otherMail = f.frames
    .get(wb)
    .at(-1)
    .mail.find((m) => m.activityId === "first-server-visit");
  f.service.remove("first-server-visit");
  assert(
    !f.frames
      .get(wb)
      .at(-1)
      .mail.some((m) => m.id === otherMail.id),
  );
  assert.throws(
    () => f.service.receive(wb, { type: "activity_claim", mailId: otherMail.id }),
    /不存在/,
  );
  f.service.receive(wa, { type: "activity_claim", mailId: mail.id });
  assert.deepEqual(f.frames.get(wa).at(-1).award, award);
  f.service.receive(wa, { type: "activity_ack", mailId: mail.id });
  f.service.remove("default-daily-login");
  f.time(new Date(2026, 9, 29, 12).getTime());
  assert.equal(f.service.rewardMultipliers().money, 2);
  f.service.remove("default-super-coal-20261028");
  assert.equal(f.service.rewardMultipliers().money, 1);
  assert.throws(() => f.service.remove("missing"), /不存在/);
  f.restart();
  assert(
    !f.service
      .adminSnapshot()
      .activities.some((x) =>
        ["first-server-visit", "default-daily-login", "default-super-coal-20261028"].includes(x.id),
      ),
  );
  const reconnected = {};
  f.service.identify(reconnected, a);
  assert.equal(
    f.frames
      .get(reconnected)
      .at(-1)
      .mail.find((m) => m.id === mail.id).confirmedAt,
    1000,
  );
});

test("accepted reward deletion persists per player, retains receipts and permits only future login cycles", (t) => {
  const f = fixture(t),
    a = identity(),
    b = identity(),
    wa = {},
    wb = {};
  f.time(new Date(2026, 9, 28, 12).getTime());
  f.service.identify(wa, a);
  f.service.identify(wb, b);
  const current = () => f.frames.get(wa).at(-1);
  const welcome = current().mail.find((m) => m.activityId === "first-server-visit");
  assert.throws(
    () => f.service.receive(wa, { type: "activity_delete", mailId: welcome.id }),
    /已接受/,
  );
  assert.throws(
    () => f.service.receive(wb, { type: "activity_delete", mailId: welcome.id }),
    /不属于/,
  );
  for (const id of ["first-server-visit", "default-daily-login"]) {
    const item = current().mail.find((m) => m.activityId === id);
    f.service.receive(wa, { type: "activity_claim", mailId: item.id });
    f.service.receive(wa, { type: "activity_ack", mailId: item.id });
    f.service.receive(wa, { type: "activity_delete", mailId: item.id });
    assert(!current().mail.some((m) => m.id === item.id));
    f.service.receive(wa, { type: "activity_delete", mailId: item.id });
    f.service.receive(wa, { type: "activity_claim", mailId: item.id });
    assert.equal(current().type, "activity_mailbox");
  }
  assert.equal(
    current().activities.find((a) => a.id === "default-daily-login").confirmedAt,
    new Date(2026, 9, 28, 12).getTime(),
  );
  assert(
    f.frames
      .get(wb)
      .at(-1)
      .mail.some((m) => m.activityId === "first-server-visit"),
  );
  assert.equal(
    f.service.adminSnapshot().activities.find((a) => a.id === "first-server-visit").accepted,
    1,
  );
  f.restart();
  const again = {};
  f.service.identify(again, a);
  assert(
    !f.frames
      .get(again)
      .at(-1)
      .mail.some((m) => m.activityId === "first-server-visit"),
  );
  f.time(new Date(2026, 9, 29, 6).getTime());
  f.service.tick();
  assert(
    f.frames
      .get(again)
      .at(-1)
      .mail.some((m) => m.activityId === "default-daily-login" && m.confirmedAt === null),
  );
});

test("cumulative kill COST persists, deduplicates targets, rewards only contributors and unlocks ACE once", (t) => {
  const f = fixture(t),
    a = {},
    b = {},
    c = {},
    ia = identity(),
    ib = identity(),
    ic = identity();
  f.service.identify(a, ia);
  f.service.identify(b, ib);
  f.service.identify(c, ic);
  const ace = "Pilot_ZEON_0079_N_ACE_CIA";
  const event = f.service.publish(
    activity("cumulative_kill_cost", {
      startsAt: new Date(1000).toISOString(),
      endsAt: new Date(5000).toISOString(),
      targetCost: 100,
      rewards: { unlockAces: [ace] },
    }),
  );
  f.service.recordKill({ id: "match:1", cost: 75, profileIds: [ia.id, ib.id] });
  f.service.recordKill({ id: "match:1", cost: 75, profileIds: [ia.id] });
  assert.equal(
    f.service.adminSnapshot().activities.find((e) => e.id === event.id).progressCost,
    75,
  );
  assert(
    !f.frames
      .get(a)
      .at(-1)
      .mail.some((m) => m.activityId === event.id),
  );
  f.service.disconnect(b);
  f.restart();
  f.service.identify(a, ia);
  f.service.recordKill({ id: "match:2", cost: 25, profileIds: [ia.id] });
  let listing = f.frames
    .get(a)
    .at(-1)
    .activities.find((e) => e.id === event.id);
  assert.equal(listing.progressCost, 100);
  const mb = {};
  f.service.identify(mb, ib);
  const reward = f.frames
    .get(mb)
    .at(-1)
    .mail.find((m) => m.activityId === event.id);
  assert.deepEqual(reward.rewards.unlockAces, [ace]);
  f.service.receive(mb, { type: "activity_claim", mailId: reward.id });
  f.service.receive(mb, { type: "activity_ack", mailId: reward.id });
  f.service.recordKill({ id: "match:3", cost: 25, profileIds: [ic.id] });
  const mc = {};
  f.service.identify(mc, ic);
  assert(
    f.frames
      .get(mc)
      .at(-1)
      .mail.some((m) => m.activityId === event.id),
  );
  f.time(6000);
  f.service.recordKill({ id: "late", cost: 100, profileIds: [ia.id] });
  f.service.identify(a, ia);
  listing = f.frames
    .get(a)
    .at(-1)
    .activities.find((e) => e.id === event.id);
  assert.equal(listing.progressCost, 125);
  assert.equal(listing.status, "ended");
  assert.equal(
    f.frames
      .get(a)
      .at(-1)
      .mail.filter((m) => m.activityId === event.id).length,
    1,
  );
  assert.throws(() => f.service.publish(activity("cumulative_kill_cost", { targetCost: 0 })));
  assert.throws(() =>
    f.service.publish(activity("next_login", { rewards: { unlockAces: ["unknown"] } })),
  );
});

test("Cima default event uses requested server-local period and a 10000 COST threshold", (t) => {
  const f = fixture(t),
    event = f.service
      .adminSnapshot()
      .activities.find((e) => e.id === "default-cima-kill-cost-20261029");
  assert.equal(event.startsAt, new Date(2026, 9, 29, 22).getTime());
  assert.equal(event.endsAt, new Date(2026, 9, 31, 6).getTime());
  assert.equal(event.targetCost, 10000);
  assert.deepEqual(event.rewards.unlockAces, ["Pilot_ZEON_0079_N_ACE_CIA"]);
});

test("stock rewards grant only chassis, ignore legacy kits and survive a claim retry", t => {
  const f=fixture(t),ws={},profile=identity();f.service.identify(ws,profile,"Stock");
  const published=f.service.publish(activity("online_now",{rewards:{inventory:{RGM_79:2},kits:{RGM_79__beam_spray:4}}}));
  const mail=f.frames.get(ws).at(-1).mail.find(item=>item.activityId===published.id);
  assert(mail);assert.deepEqual(mail.rewards.inventory,{RGM_79:2});
  f.service.receive(ws,{type:"activity_claim",mailId:mail.id});
  const award=f.frames.get(ws).at(-1).award;assert.equal(award.kits,undefined);
  f.service.receive(ws,{type:"activity_claim",mailId:mail.id});assert.deepEqual(f.frames.get(ws).at(-1).award,award);
  assert.throws(()=>f.service.publish(activity("online_now",{rewards:{inventory:{not_a_unit:1}}})));
  assert.throws(()=>f.service.publish(activity("online_now",{rewards:{inventory:{RGM_79:-1}}})));
});

test("legacy equipment gifts are filtered on the wire without erasing historical rewards", t => {
  const f = fixture(t), profile = identity(), ws = {};
  f.service.identify(ws,profile);
  const published = f.service.publish(activity("online_now",{rewards:{inventory:{RGM_79:2}}}));
  const stored = JSON.parse(fs.readFileSync(f.options.storePath,"utf8"));
  const definition = stored.activities.find(item => item.id === published.id);
  const pending = stored.players[profile.id].mail.find(item => item.activityId === published.id);
  const legacy = { RGM_79__beam_spray:4 };
  definition.rewards.kits = legacy; pending.rewards.kits = legacy;
  definition.stockConfigurations = { RGM_79:{kitId:"RGM_79__beam_spray"} };
  fs.writeFileSync(f.options.storePath,JSON.stringify(stored));
  f.restart();
  const next = {}; f.service.identify(next,profile);
  const mail = f.frames.get(next).at(-1).mail.find(item => item.activityId === published.id);
  assert.equal(mail.rewards.kits,undefined);
  const listing = f.service.adminSnapshot().activities.find(item => item.id === published.id);
  assert.equal(listing.rewards.kits,undefined); assert.equal(listing.stockConfigurations,undefined);
  f.service.receive(next,{type:"activity_claim",mailId:mail.id});
  assert.equal(f.frames.get(next).at(-1).award.kits,undefined);
  const after = JSON.parse(fs.readFileSync(f.options.storePath,"utf8"));
  assert.deepEqual(after.activities.find(item => item.id === published.id).rewards.kits,legacy);
  assert.deepEqual(after.players[profile.id].mail.find(item => item.id === mail.id).rewards.kits,legacy);
});

test("published reward edits update pending mail, preserve in-flight receipts and persist for later delivery", (t) => {
  const f = fixture(t);
  const players = [0, 1, 2].map(() => ({ ws: {}, identity: identity() }));
  for (const p of players) f.service.identify(p.ws, p.identity, "Reward edit");
  const event = f.service.publish(activity("next_login"));
  for (const p of players) f.service.identify(p.ws, p.identity, "Reward edit");
  // Mailbox protocol is also used by normal activity_list responses.
  const mailFor = (p) =>
    f.frames
      .get(p.ws)
      .filter((frame) => frame.mail)
      .at(-1)
      .mail.find((mail) => mail.activityId === event.id);
  const original = players.map(mailFor);
  f.service.receive(players[1].ws, { type: "activity_claim", mailId: original[1].id });
  const receipt = f.frames.get(players[1].ws).at(-1).award;
  f.service.receive(players[2].ws, { type: "activity_claim", mailId: original[2].id });
  f.service.receive(players[2].ws, { type: "activity_ack", mailId: original[2].id });
  const rewards = {
    money: 123,
    supplies: 456,
    inventory: { RGM_79: 2 },
    kits: { RGM_79__beam_spray: 3 },
    licenses: { MS_14A: true },
    unlockUnits: ["RX_78_2"],
    unlockAces: ["Pilot_ZEON_0079_N_ACE_CIA"],
    pluginInventory: { frame: 3 },
  };
  f.service.updateCopy(event.id, "Updated", "New reward", {
    rewards, stockConfigurations:{RGM_79:{kitId:"RGM_79__beam_spray",extraKits:{RGM_79__beam_spray:1}}}
  });
  const current = f.service.adminSnapshot().activities.find((a) => a.id === event.id);
  assert.deepEqual(mailFor(players[0]).rewards, current.rewards);
  assert.equal(mailFor(players[0]).claimedAt, null);
  for (const index of [1, 2])
    assert.deepEqual(mailFor(players[index]).rewards, original[index].rewards);
  assert.notEqual(mailFor(players[2]).confirmedAt, null);
  f.service.receive(players[1].ws, { type: "activity_claim", mailId: original[1].id });
  assert.deepEqual(f.frames.get(players[1].ws).at(-1).award, receipt);
  assert.throws(() =>
    f.service.updateCopy(event.id, "Invalid", "Invalid", {
      rewards: { inventory: { RGM_79: -1 } },
    }),
  );
  assert.deepEqual(
    f.service.adminSnapshot().activities.find((a) => a.id === event.id),
    current,
  );

  assert.deepEqual(f.service.adminSnapshot().activities.find(a => a.id === event.id), current);
  f.restart();
  assert.deepEqual(f.service.adminSnapshot().activities.find(a => a.id === event.id).stockConfigurations,current.stockConfigurations);
  for (const p of players) f.service.identify(p.ws, p.identity, "Reloaded");
  assert.equal(mailFor(players[0]).id, original[0].id);
  assert.deepEqual(mailFor(players[0]).rewards, current.rewards);
  const later = { ws: {}, identity: identity() };
  f.service.identify(later.ws, later.identity, "Later");
  assert.deepEqual(mailFor(later).rewards, current.rewards);
});

test("module gifts validate quantities and retain the same claim receipt on retry", t => {
  const f=fixture(t), ws={}, profile=identity();
  f.service.identify(ws,profile);
  const event=f.service.publish(activity('online_now',{rewards:{pluginInventory:{frame:3},unlockUnits:['RX_78_2']}}));
  const mail=f.frames.get(ws).at(-1).mail.find(m=>m.activityId===event.id);
  assert.deepEqual(mail.rewards.pluginInventory,{frame:3});
  assert.equal(mail.rewards.licenses.RX_78_2,true);
  assert.deepEqual(mail.rewards.unlockUnits,[]);
  f.service.receive(ws,{type:'activity_claim',mailId:mail.id});
  const award=f.frames.get(ws).at(-1).award;
  f.service.receive(ws,{type:'activity_claim',mailId:mail.id});
  assert.deepEqual(f.frames.get(ws).at(-1).award,award);
  for(const pluginInventory of [{missing:1},{frame:-1},{frame:1.5},{frame:1000001}])
    assert.throws(()=>f.service.publish(activity('online_now',{rewards:{pluginInventory}})));
});

test("supply token gifts validate quantities, survive restart and retain the same claim receipt", t => {
  const f=fixture(t),ws={},profile=identity();
  f.service.identify(ws,profile);
  const tokens={"0079t1-token":123,"thunderbolt-token":45,"celestial-being-token":67};
  const event=f.service.publish(activity("online_now",{rewards:{itemInventory:tokens}}));
  const mail=f.frames.get(ws).at(-1).mail.find(item=>item.activityId===event.id);
  assert.deepEqual(mail.rewards.itemInventory,tokens);
  f.service.receive(ws,{type:"activity_claim",mailId:mail.id});
  const award=f.frames.get(ws).at(-1).award;
  assert.deepEqual(award.itemInventory,tokens);
  f.restart();const reconnect={};f.service.identify(reconnect,profile);
  f.service.receive(reconnect,{type:"activity_claim",mailId:mail.id});
  assert.deepEqual(f.frames.get(reconnect).at(-1).award,award);
  for(const itemInventory of [null,[],{"missing":1},{"0079t1-token":-1},{"0079t1-token":1.5},{"0079t1-token":1000001}])
    assert.throws(()=>f.service.publish(activity("online_now",{rewards:{itemInventory}})));
  const empty=f.service.publish(activity("online_now",{rewards:{itemInventory:{"0079t1-token":0}}}));
  assert.equal(empty.rewards.itemInventory,undefined);
});

test('activity gifts validate level, fixed choices and six-slot presets',t=>{
 const f=fixture(t),reward={unitId:'RGM_79',count:1,unitGrowth:{level:6,trait:'hp',elite:'guts'},plugins:['frame','antenna']};
 const event=f.service.publish(activity('online_now',{rewards:{unitRewards:[reward],rentals:[{...reward,uses:3}]}}));
 assert.equal(event.rewards.unitRewards[0].unitGrowth.elite,'guts');assert.equal(event.rewards.rentals[0].unitGrowth.level,6);
 f.restart();assert.equal(f.service.adminSnapshot().activities.find(a=>a.id===event.id).rewards.unitRewards[0].plugins[1],'antenna');
 for(const unitGrowth of [{level:7},{level:1,trait:'hp'},{level:5,elite:'guts'},{level:6,elite:'missing'}])
   assert.throws(()=>f.service.publish(activity('online_now',{rewards:{unitRewards:[{...reward,unitGrowth}]}})));
 assert.throws(()=>f.service.publish(activity('online_now',{rewards:{unitRewards:[{...reward,unitGrowth:{level:1}}]}})));
});
