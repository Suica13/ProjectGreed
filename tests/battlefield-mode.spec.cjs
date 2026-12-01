const { test, expect } = require("@playwright/test");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
for (const width of [1600, 390])
  test("NewCity battlefield, permanent casualties and headquarters HUD / " + width, async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve("public/client.html")).href);
    await expect(page.locator("#openSkirmish")).toBeEnabled();
    await page.locator("#profileCompanyName").fill("River Bay PMC");
    await page.locator("#profileOnboardingConfirm").click();
    await page.evaluate(() => {
      const original = createRoomEngine;
      createRoomEngine = (options) =>
        (window.bfEngine = original({ ...options, aiDelayMs: 999999 }));
      Formation.current = () => { const u=Economy.snapshot().storage.ships[0]; return [{unitId:u.unitId,kitId:u.kitId || "standard",stockId:u.id,customPilot:Formation.storedPilot(u)}]; };
    });
    await page.locator("#openSkirmish").click();
    await page.locator("#createOfflineRoom").click();
    await page.locator("#offlineRoomMode").selectOption("battlefield");
    await page.locator("#confirmOfflineMode").click();
    if (width === 390) await page.getByRole("button", { name: "房间设置", exact: true }).click();
    await expect(page.locator("#battlefieldRoomOptions")).toBeVisible();
    if (width === 390) await page.locator("#closeRoomSettingsSheet").click();
    expect(await page.evaluate(() => Net.snapshot.you.seat)).toBe(2);
    expect(await page.locator("#removeSeatAI0, #removeSeatAI1").count()).toBe(0);
    await page.locator("#startRoomGame").click();
    await page.getByRole("button", {name:"确定准备",exact:true}).click();
    await expect(page.locator("#confirmFinalFormation")).toBeVisible();
    await page.locator("#confirmFinalFormation").click();
    await page.getByRole("button", {name:"确定准备",exact:true}).click();
    await expect(page.locator("#confirmDeployment")).toBeVisible();
    await page.locator("#confirmDeployment").click();
    await expect(page.locator("#battlefieldStatus")).toBeVisible();
    await expect(page.locator(".battlefield-strength-text")).toHaveText(["40,000/40,000", "40,000/40,000"]);
    await expect.poll(() => page.evaluate(() => !BattleAssets.loading && Net.canAct())).toBe(true);
    expect(await page.evaluate(() => Net.snapshot.settings.mapId)).toBe("battlefield_newcity");
    expect(await page.locator("#battlefieldDeploymentDialog").count()).toBe(0);
    const dimensions = await page.evaluate(() => {
      const sizes = [];
      const ctx = {save(){},restore(){},beginPath(){},arc(){},stroke(){},moveTo(){},lineTo(){},fillText(){},
        drawImage(image,x,y,w,h){sizes.push([w,h]);}};
      BattlefieldUI.drawCampaignObjective(ctx,{kind:'point'},0,0,0,40);
      const contract = sizes.splice(0);
      BattlefieldUI.draw(ctx,0,0,40);
      const scale=BattlefieldUI.facilityMapScale('Facility_HQ__standard',40,100);
      return {contract,battlefield:sizes,hqExtent:scale*SpriteRenderer.radius('Facility_HQ__standard')*2};
    });
    expect(dimensions.contract.length).toBeGreaterThan(0);
    expect(dimensions.battlefield.length).toBeGreaterThan(0);
    expect(dimensions.battlefield[0]).toEqual(dimensions.contract[0]);
    expect(Math.max(...dimensions.contract[0])).toBeLessThanOrEqual(36.01);
    expect(dimensions.hqExtent).toBeLessThanOrEqual(36.01);
    await page.evaluate(() => {
      const room = [...bfEngine.rooms.values()][0];
      const actor = room.game.units.find(u => u.ownerSeat === Net.seat && !u.facility);
      actor.hp = 0;
      const bases = room.game.units.filter(u => u.team === 0 && u.facility?.type === "base");
      bases[0].hp = 0;
      room.revision++; bfEngine.broadcast(room);
    });
    await expect(page.locator("#battlefieldRounds")).toContainText("HQ 2/3 : 3/3");
    expect(await page.locator(".battlefield-strength-fill").first().evaluate(el=>parseFloat(el.style.width))).toBeLessThan(100);
    expect(await page.evaluate(() => game.winner)).toBe(null);
    expect(await page.evaluate(() => game.battlefield.reserves.length)).toBe(0);
    await page.evaluate(() => { EnvironmentVisuals.fog=()=>{}; MapCamera.fit(); MapCamera.focus(15,9.5,{preserveZoom:true}); });
    await page.screenshot({path:"tmp/verification/screenshots/newcity-battlefield-"+width+".png"});
    const box=await page.locator("#battlefieldStatus").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
  });
