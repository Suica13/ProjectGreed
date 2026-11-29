const { test, expect } = require("@playwright/test"),
  { pathToFileURL } = require("node:url"),
  path = require("node:path");
test("native effect sheets, fog masks, snow and preview sprites retain GPU visual parity", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.stack));
  await page.goto(pathToFileURL(path.resolve("public/client.html")).href, { timeout: 60000 });
  await page.waitForFunction(() => assetsReady);
  const result = await page.evaluate(async () => {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
    const ids = Object.keys(ART.effects).slice(0, 36);
    await SpriteRenderer.ensureAssets(ids.map((id) => ART.effects[id].asset));
    const a = document.createElement("canvas"),
      b = document.createElement("canvas");
    a.width = b.width = 960;
    a.height = b.height = 640;
    const cpu = a.getContext("2d"),
      gpu = SceneGraphics.context(b);
    const samples = [];
    for (const weather of ["clear", "rain", "blizzard"]) {
      function paint(c) {
        c.fillStyle = "#345060";
        c.fillRect(0, 0, 960, 640);
        const clip = new Path2D();
        clip.rect(0, 0, 720, 640);
        clip.rect(720, 0, 240, 320);
        SpriteEffects.setFogClip(clip, c);
        ids.forEach((id, i) =>
          SpriteEffects.draw(
            c,
            id,
            65 + (i % 9) * 105,
            65 + Math.floor(i / 9) * 130,
            0.4,
            ART.effects[id].duration * 0.35,
            i % 2 ? 35 : 0,
          ),
        );
        SpriteEffects.setFogClip(null);
        BattlefieldWeather.reset();
        BattlefieldWeather.draw(
          c,
          960,
          640,
          3000,
          Rules.getMap(),
          { weather, weatherCycle: false, time: "noon" },
          1,
          121,
          { tile: 30, ox: 0, oy: 0 },
        );
      }
      paint(cpu);
      SceneGraphics.begin(b);
      paint(gpu);
      SceneGraphics.end(b);
      const p = cpu.getImageData(0, 0, 960, 640).data,
        q = gpu.getImageData(0, 0, 960, 640).data;
      let total = 0,
        bad = 0;
      for (let i = 0; i < p.length; i += 4) {
        let d = 0;
        for (let k = 0; k < 4; k++) d += Math.abs(p[i + k] - q[i + k]);
        total += d;
        if (d > 140) bad++;
      }
      samples.push({
        weather,
        mean: total / p.length,
        bad: bad / (960 * 640),
        stats: SceneGraphics.stats(b),
      });
    }
    const model = "RGM_79__machine_gun";
    await SpriteRenderer.ensureModels([model]);
    const cards = [];
    for (let i = 0; i < 40; i++) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      UnitPreview.renderPreview(model, c, 90, "card");
      cards.push(c.dataset.renderBackend);
    }
    const entry = { unitId: "RGM_79", kitId: "machine_gun" };
    game = Rules.create(false, 1, [[entry], [entry]], false, { fogMode: "disabled" });
    const [left, right] = game.units;
    right.x = left.x + 2;
    right.y = left.y;
    const event = Rules.fight(game, left, right, Rules.modelOf(left).weapons[0], "defend")[0];
    await SpriteRenderer.ensureAssets(SpriteRenderer.battleKeys({ game }));
    const battle = document.createElement("canvas");
    battle.style.cssText = "position:fixed;left:-10000px;width:960px;height:640px";
    document.body.append(battle);
    for (const ratio of [0, 0.4, 0.75, 1])
      BattleScene.draw(battle, {
        left,
        right,
        event,
        ratio,
        time: ratio,
        elapsed: ratio,
        completed: false,
        displayHp: { [left.id]: left.hp, [right.id]: right.hp },
      });
    const battleStats = SceneGraphics.stats(battle),
      battleError = SceneGraphics.context(battle).gl.getError();
    battle.remove();
    return { samples, cards, battleStats, battleError, error: gpu.gl.getError() };
  });
  console.log("WEBGL_EFFECTS " + JSON.stringify(result.samples));
  expect(errors).toEqual([]);
  expect(result.error).toBe(0);
  expect(result.battleError).toBe(0);
  expect(result.battleStats.quads).toBeGreaterThan(0);
  for (const s of result.samples) {
    expect(s.mean).toBeLessThan(4);
    expect(s.bad).toBeLessThan(0.04);
  }
  expect(result.cards.every((x) => x === "webgl")).toBe(true);
});
