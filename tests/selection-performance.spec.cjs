const { test, expect } = require("@playwright/test"),
  { pathToFileURL } = require("node:url"),
  path = require("node:path"),
  fs = require("node:fs");
test("selected squads and ships keep range caches while moving the camera", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.stack));
  await page.goto(pathToFileURL(path.resolve("public/client.html")).href, { timeout: 60000 });
  await page.waitForFunction(() => assetsReady, null, { timeout: 60000 });
  await page.locator("#profileCompanyName").fill("GPU benchmark");
  await page.locator("#profileOnboardingConfirm").click();
  const result = await page.evaluate(async () => {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
    Net.leave();
    session++;
    const e = { unitId: "RGM_79", kitId: "machine_gun" };
    game = Rules.create(false, 1, [[e], [e]], false, { fogMode: "disabled" });
    const a = game.units[0];
    game.units = Array.from({ length: 200 }, (_, i) => ({
      ...structuredClone(a),
      id: "gpu-" + i,
      x: 2 + (i % 20),
      y: 2 + Math.floor(i / 20),
      acted: false,
    }));
    game.tiles.forEach((r) => r.fill("plain"));
    game.deployment = null;
    game.winner = null;
    phase = "idle";
    pending = moving = battleView = null;
    selected = null;
    mode = "select";
    await SpriteRenderer.ensureModels([a.model]);
    setPageView("game");
    MapCamera.fit();
    MapCamera.setPercent(6);
    MapCamera.focus(12, 7, { preserveZoom: true });
    update();
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;

    game.units.forEach((u,i)=>{u.squadId='squad-'+Math.floor(i/3);u.squadSlot=i%3;});
    const original=mapRanges; let rangeMs=0, misses=0;
    mapRanges=function(...args){ const old=mapRangeCache,t=performance.now(); const r=original(...args);rangeMs+=performance.now()-t;if(old!==mapRangeCache)misses++;return r;};
    const reports=[];
    for(const kind of ['none','squad','ship']) {
      if(kind==='ship'){ const model=Object.keys(Rules.models).find(id=>Rules.models[id].ship && id.includes('SALAMIS'))||Object.keys(Rules.models).find(id=>Rules.models[id].ship); game.units[0].model=model;await SpriteRenderer.ensureModels([model]); }
      selected=kind==='none'?null:game.units[0].id;
      for(const motion of ['idle','pan','zoom']) {
        rangeMs=0;misses=0;const times=[];let rasters=0,bytes=0;
        for(let i=0;i<20;i++) {if(motion==='pan')MapCamera.focus(12+i*.1,7,{preserveZoom:true});if(motion==='zoom')MapCamera.setPercent(6+i*.2);const t=performance.now();drawMap(1000);times.push(performance.now()-t);const s=SceneGraphics.stats(byId('map'));rasters+=s.pathRasters;bytes+=s.uploadBytes;}
        reports.push({kind,motion,ms:times.reduce((a,b)=>a+b)/times.length,max:Math.max(...times),rangeMs,misses,rasters,bytes});
      }
    }
    return reports;
  });
  console.log(JSON.stringify(result));
  fs.mkdirSync('tmp/verification/reports',{recursive:true});fs.writeFileSync('tmp/verification/reports/selection-performance.json',JSON.stringify(result,null,2));
  expect(errors).toEqual([]);
  for (const r of result.filter(r => r.kind !== 'none' && r.motion !== 'idle')) {
    expect(r.misses, r.kind + ' camera movement must reuse gameplay ranges').toBe(0);
    expect(r.bytes, r.kind + ' camera movement must not upload viewport-sized grid images').toBeLessThan(2 * 1024 * 1024);
  }
});
