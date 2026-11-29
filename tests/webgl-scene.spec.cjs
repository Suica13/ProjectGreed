const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
test("oversized sprite sheets preserve source pixels across GPU texture limits", async ({
  page,
}) => {
  await page.setContent('<canvas id="gpu" width="400" height="80"></canvas>');
  await page.addScriptTag({ content: fs.readFileSync("client/scene-graphics.js", "utf8") });
  const result = await page.evaluate(() => {
    const canvas = document.getElementById("gpu"),
      gpu = SceneGraphics.begin(canvas);
    gpu.maxTexture = 128;
    gpu.imageSmoothingEnabled = false;
    const source = document.createElement("canvas");
    source.width = 600;
    source.height = 32;
    const c = source.getContext("2d");
    for (let i = 0; i < 600; i++) {
      c.fillStyle = i % 2 ? "#ff0000" : "#00ff00";
      c.fillRect(i, 0, 1, 32);
    }
    SceneGraphics.cacheSource(source);
    gpu.drawImage(source, 101, 0, 390, 32, 0, 0, 390, 32);
    SceneGraphics.end(canvas);
    const pixels = gpu.getImageData(0, 0, 390, 1).data;
    let mismatch = 0;
    for (let i = 0; i < 390; i++)
      if (
        pixels[i * 4] !== ((i + 101) % 2 ? 255 : 0) ||
        pixels[i * 4 + 1] !== ((i + 101) % 2 ? 0 : 255)
      )
        mismatch++;
    return { mismatch, error: gpu.gl.getError(), largePixels: gpu.largePixels };
  });
  expect(result.mismatch).toBe(0);
  expect(result.error).toBe(0);
  expect(result.largePixels).toBeLessThan(8 * 1024 * 1024);
});
test("small image atlases batch independent sprites and safely evict full pages", async ({
  page,
}) => {
  await page.setContent('<canvas id="gpu" width="512" height="384"></canvas>');
  await page.addScriptTag({ content: fs.readFileSync("client/scene-graphics.js", "utf8") });
  const result = await page.evaluate(async () => {
    const canvas = document.getElementById("gpu"),
      c = SceneGraphics.context(canvas),
      images = [];
    for (let i = 0; i < 24; i++) {
      const source = document.createElement("canvas");
      source.width = source.height = 40;
      const p = source.getContext("2d");
      p.fillStyle = `rgb(${i * 10},50,90)`;
      p.fillRect(0, 0, 40, 40);
      const image = new Image();
      image.src = source.toDataURL();
      await image.decode();
      images.push(image);
    }
    function draw() {
      SceneGraphics.begin(canvas);
      images.forEach((image, i) => c.drawImage(image, (i % 12) * 40, Math.floor(i / 12) * 40));
      SceneGraphics.end(canvas);
    }
    draw();
    draw();
    const warm = SceneGraphics.stats(canvas),
      pixels = images.map((_, i) => [
        ...c.getImageData((i % 12) * 40 + 10, Math.floor(i / 12) * 40 + 10, 1, 1).data,
      ]);
    c.textureBudget = 4 * 1024 * 1024 + 1024;
    const large = [];
    for (let i = 0; i < 12; i++) {
      const source = document.createElement("canvas");
      source.width = source.height = 512;
      const p = source.getContext("2d");
      p.fillStyle = `rgb(${i * 20},70,110)`;
      p.fillRect(0, 0, 512, 512);
      const image = new Image();
      image.src = source.toDataURL();
      await image.decode();
      large.push(image);
    }
    SceneGraphics.begin(canvas);
    large.forEach((image, i) => c.drawImage(image, i * 40, 120, 32, 32));
    SceneGraphics.end(canvas);
    return {
      warm,
      pixels,
      after: large.map((_, i) => [...c.getImageData(i * 40 + 10, 130, 1, 1).data]),
      bytes: c.textureBytes,
      error: c.gl.getError(),
    };
  });
  expect(result.warm.drawCalls).toBe(1);
  expect(result.warm.uploads).toBe(0);
  expect(result.pixels).toEqual(Array.from({ length: 24 }, (_, i) => [i * 10, 50, 90, 255]));
  expect(result.after).toEqual(Array.from({ length: 12 }, (_, i) => [i * 20, 70, 110, 255]));
  expect(result.bytes).toBeLessThanOrEqual(4 * 1024 * 1024 + 1024);
  expect(result.error).toBe(0);
});
test("GPU compositor matches Canvas transforms, crop, opacity, filters, paths, text and fog clips", async ({
  page,
}) => {
  await page.setContent(
    '<canvas id="reference" width="512" height="384"></canvas><canvas id="gpu" width="512" height="384"></canvas>',
  );
  await page.addScriptTag({ content: fs.readFileSync("client/scene-graphics.js", "utf8") });
  const result = await page.evaluate(() => {
    const reference = document.getElementById("reference"),
      gpu = document.getElementById("gpu"),
      a = reference.getContext("2d"),
      b = SceneGraphics.begin(gpu);
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 32;
    const s = sprite.getContext("2d");
    s.fillStyle = "#e02080";
    s.fillRect(0, 0, 16, 32);
    s.fillStyle = "#20a0e0";
    s.fillRect(16, 0, 16, 32);
    SceneGraphics.cacheSource(sprite);
    function draw(c) {
      c.fillStyle = "#26333f";
      c.fillRect(0, 0, 512, 384);
      c.save();
      c.translate(90, 75);
      c.rotate(0.3);
      c.scale(-2, 1.5);
      c.globalAlpha = 0.65;
      c.drawImage(sprite, 4, 3, 22, 26, -16, -16, 32, 32);
      c.restore();
      c.filter = "grayscale(1) brightness(.45)";
      c.drawImage(sprite, 150, 40, 70, 70);
      c.filter = "none";
      c.fillStyle = "#60e0a0";
      c.fillRect(240, 40, 60, 70);
      c.strokeStyle = "#ffb030";
      c.lineWidth = 3;
      c.strokeRect(240, 40, 60, 70);
      c.beginPath();
      c.moveTo(30, 180);
      c.lineTo(140, 150);
      c.quadraticCurveTo(190, 230, 50, 245);
      c.closePath();
      c.fillStyle = "#9170e0";
      c.fill();
      c.stroke();
      c.save();
      const clip = new Path2D();
      clip.arc(300, 220, 50, 0, Math.PI * 2);
      c.clip(clip);
      c.drawImage(sprite, 210, 160, 180, 140);
      c.restore();
      c.beginPath();
      c.arc(410, 80, 65, 0, Math.PI * 2);
      c.fillStyle = "#40d0b080";
      c.fill();
      c.font = "18px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "white";
      c.fillText("WebGL / 0079", 240, 320);
    }
    draw(a);
    draw(b);
    SceneGraphics.end(gpu);
    const p = a.getImageData(0, 0, 512, 384).data,
      q = b.getImageData(0, 0, 512, 384).data;
    let total = 0,
      bad = 0;
    for (let i = 0; i < p.length; i += 4) {
      let delta = 0;
      for (let k = 0; k < 4; k++) delta += Math.abs(p[i + k] - q[i + k]);
      total += delta;
      if (delta > 100) bad++;
    }
    return {
      mean: total / p.length,
      bad: bad / (512 * 384),
      stats: SceneGraphics.stats(gpu),
      backend: b.backend,
      error: b.gl.getError(),
    };
  });
  console.log("WEBGL_PARITY " + JSON.stringify(result));
  expect(result.backend).toBe("webgl");
  expect(result.error).toBe(0);
  expect(result.mean).toBeLessThan(2);
  expect(result.bad).toBeLessThan(0.025);
});
test("GPU batches reused textures, updates mutable canvases, resizes and restores context loss", async ({
  page,
}) => {
  await page.setContent('<canvas id="gpu" width="512" height="384"></canvas>');
  await page.addScriptTag({ content: fs.readFileSync("client/scene-graphics.js", "utf8") });
  const before = await page.evaluate(() => {
    const canvas = document.getElementById("gpu"),
      c = SceneGraphics.begin(canvas),
      image = document.createElement("canvas");
    image.width = image.height = 8;
    image.getContext("2d").fillRect(0, 0, 8, 8);
    SceneGraphics.cacheSource(image);
    window.gpuSource = image;
    for (let i = 0; i < 1000; i++) c.drawImage(image, (i % 50) * 10, Math.floor(i / 50) * 10);
    SceneGraphics.end(canvas);
    SceneGraphics.begin(canvas);
    for (let i = 0; i < 1000; i++) c.drawImage(image, (i % 50) * 10, Math.floor(i / 50) * 10);
    SceneGraphics.end(canvas);
    return SceneGraphics.stats(canvas);
  });
  expect(before.quads).toBe(1000);
  expect(before.drawCalls).toBeLessThan(5);
  expect(before.uploads).toBe(0);
  await page.evaluate(() => {
    const c = SceneGraphics.context(document.getElementById("gpu"));
    window.lossExtension = c.gl.getExtension("WEBGL_lose_context");
    lossExtension.loseContext();
  });
  await page.waitForFunction(() => SceneGraphics.stats(document.getElementById("gpu")).lost);
  await page.evaluate(() => lossExtension.restoreContext());
  await page.waitForFunction(() => !SceneGraphics.stats(document.getElementById("gpu")).lost);
  const after = await page.evaluate(() => {
    const canvas = document.getElementById("gpu");
    canvas.width = 640;
    const c = SceneGraphics.begin(canvas),
      s = gpuSource.getContext("2d");
    s.fillStyle = "#ff0000";
    s.fillRect(0, 0, 8, 8);
    SceneGraphics.cacheSource(gpuSource);
    c.drawImage(gpuSource, 0, 0, 16, 16);
    SceneGraphics.end(canvas);
    return { pixel: [...c.getImageData(4, 4, 1, 1).data], error: c.gl.getError() };
  });
  expect(after.pixel).toEqual([255, 0, 0, 255]);
  expect(after.error).toBe(0);
});
