const { test, expect } = require("@playwright/test"),
  { pathToFileURL } = require("node:url"),
  path = require("node:path"),
  fs = require("node:fs");
test("200-unit battlefield keeps GPU rendering, bounded uploads and Canvas visual parity", async ({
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
    const canvas = byId("map"),
      gpu = SceneGraphics.context(canvas);
    for (let i = 0; i < 24; i++) drawMap(1000);
    const gpuTimes = [];
    for (let i = 0; i < 30; i++) {
      const t = performance.now();
      drawMap(1000);
      gpuTimes.push(performance.now() - t);
    }
    const stats = SceneGraphics.stats(canvas),
      pixels = gpu.getImageData(0, 0, canvas.width, canvas.height),
      w = canvas.width,
      h = canvas.height;
    const reference = document.createElement("canvas");
    reference.width = w;
    reference.height = h;
    const cpu = reference.getContext("2d"),
      begin = SceneGraphics.begin,
      end = SceneGraphics.end;
    SceneGraphics.begin = () => cpu;
    SceneGraphics.end = () => {};
    let cpuTimes = [];
    try {
      for (let i = 0; i < 30; i++) {
        const t = performance.now();
        drawMap(1000);
        cpuTimes.push(performance.now() - t);
      }
    } finally {
      SceneGraphics.begin = begin;
      SceneGraphics.end = end;
    }
    const expected = cpu.getImageData(0, 0, w, h).data,
      actual = pixels.data;
    let delta = 0,
      bad = 0;
    for (let i = 0; i < expected.length; i += 4) {
      let d = 0;
      for (let k = 0; k < 4; k++) d += Math.abs(expected[i + k] - actual[i + k]);
      delta += d;
      if (d > 120) bad++;
    }
    drawMap(1000);
    const liveCanvas = document.createElement("canvas");
    liveCanvas.width = 1200;
    liveCanvas.height = 800;
    const liveGPU = SceneGraphics.context(liveCanvas),
      liveCPU = document.createElement("canvas");
    liveCPU.width = 1200;
    liveCPU.height = 800;
    const liveReference = liveCPU.getContext("2d");
    const clip =
      Object.keys(SpriteRenderer.models[a.model].animations).find((n) => /Walk|Move/.test(n)) ||
      "Common_Idle";
    function animated(ctx, time) {
      SpriteRenderer.beginFrame();
      ctx.clearRect(0, 0, 1200, 800);
      for (let i = 0; i < 200; i++)
        SpriteRenderer.draw(
          ctx,
          a.model,
          30 + (i % 20) * 60,
          35 + Math.floor(i / 20) * 75,
          1,
          90,
          clip,
          time + i / 100,
          UnitModels[a.model].weapons[0].id,
          true,
          true,
          true,
          {},
          90,
          false,
          true,
        );
      SpriteRenderer.endFrame();
    }
    const liveGpuTimes = [],
      liveCpuTimes = [];
    for (let i = 0; i < 36; i++) {
      const t = performance.now();
      SceneGraphics.begin(liveCanvas);
      animated(liveGPU, i / 60);
      SceneGraphics.end(liveCanvas);
      if (i >= 12) liveGpuTimes.push(performance.now() - t);
      const t2 = performance.now();
      animated(liveReference, i / 60);
      if (i >= 12) liveCpuTimes.push(performance.now() - t2);
    }
    const dynamic = {
      gpuMedian: liveGpuTimes.sort((a, b) => a - b)[12],
      canvasMedian: liveCpuTimes.sort((a, b) => a - b)[12],
      stats: SceneGraphics.stats(liveCanvas),
    };
    const debug = gpu.gl.getExtension("WEBGL_debug_renderer_info");
    return {
      backend: gpu.backend,
      dynamic,
      stats,
      error: gpu.gl.getError(),
      mean: delta / expected.length,
      bad: bad / (w * h),
      gpuMedian: gpuTimes.sort((a, b) => a - b)[15],
      canvasMedian: cpuTimes.sort((a, b) => a - b)[15],
      renderer: debug ? gpu.gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : "unknown",
      width: w,
      height: h,
    };
  });
  fs.mkdirSync("tmp/verification/reports", { recursive: true });
  fs.writeFileSync(
    "tmp/verification/reports/webgl-battlefield.json",
    JSON.stringify(result, null, 2),
  );
  console.log("WEBGL_BATTLEFIELD " + JSON.stringify(result));
  await page
    .locator("#map")
    .screenshot({ path: "tmp/verification/screenshots/webgl-battlefield.png" });
  expect(errors).toEqual([]);
  expect(result.backend).toBe("webgl");
  expect(result.error).toBe(0);
  expect(result.stats.quads).toBeGreaterThan(200);
  expect(result.stats.uploads).toBeLessThan(20);
  expect(result.mean).toBeLessThan(5);
  expect(result.bad).toBeLessThan(0.06);
});
