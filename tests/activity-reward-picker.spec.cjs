const { test, expect } = require("@playwright/test");
const { createServer } = require("../server.js");
for (const width of [1280, 390])
  test(`activity configured unit and rental rewards at ${width}px`, async ({
    page,
  }, testInfo) => {
    const app = createServer({ host: "127.0.0.1", port: 0 }),
      address = await app.listen();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: 900 });
    const choose = async (id) => {
      await page.locator("#rewardUnitSearch").fill(id);
      await page.locator(`#rewardUnitList [data-unit-id="${id}"]`).click();
    };
    try {
      await page.goto(`http://127.0.0.1:${address.port}/admin/activities.html`);
      await expect(page.locator("#activities button").first()).toBeVisible();
      await page.locator("#title").fill("Configurable stock");
      await page.locator("#addChassisStock").click();
      const names = await page
        .locator("#rewardUnitList button")
        .evaluateAll((buttons) => buttons.map((b) => b.firstChild.textContent));
      expect(names).toEqual(
        [...names].sort(new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" }).compare),
      );
      await page.locator("#rewardUnitSearch").fill("MS_06F");
      await page.locator("#rewardUnitFaction").selectOption("EFSF");
      await expect(page.locator('#rewardUnitList [data-unit-id="MS_06F"]')).toHaveCount(0);
      await page.locator("#rewardUnitFaction").selectOption("ZEON");
      await page.locator("#rewardUnitEra").selectOption("UC_0079_T1");
      await page.locator("#rewardUnitType").selectOption("MS");
      await choose("MS_06F");
      await page.locator("#rewardChassisCount").fill("9");
      await page.locator("#cancelRewardConfig").click();
      await expect(page.locator("#stockRewards .reward-summary")).toHaveCount(0);
      await choose("MS_06F");
      await page.screenshot({path:testInfo.outputPath("reward-config.png")});
      await page.locator("#rewardChassisCount").fill("2");
      await page.locator("#rewardUnitLevel").selectOption("6");
      await expect(page.locator("#rewardRentalPlugins select")).toHaveCount(8);
      await expect(page.locator("#rewardRentalPlugins select:disabled")).toHaveCount(0);
      await page.locator("#rewardUnitTrait").selectOption("hp");
      await page.locator("#rewardUnitElite").selectOption("guts");
      await page.locator("#rewardRentalPlugins select").nth(0).selectOption("frame");
      await page.locator("#confirmRewardConfig").click();
      await expect(page.locator('#stockRewards [data-unit-id="MS_06F"]')).toContainText("机体 ×2");
      await expect(page.locator('#addUnlock')).toHaveCount(0);
      await page.locator('#addPluginReward').click();
      await page.locator('#pluginRewards select').selectOption('frame');
      await page.locator('#pluginRewards input').fill('3');
      await page.locator("#supplyTokens").fill("123");
      await page.locator("#publish").click();
      await expect(page.locator("#status")).toContainText("活动已发布");
      const event = app.activities.adminSnapshot().activities.at(-1);
      expect(event.rewards.unitRewards[0]).toMatchObject({unitId:"MS_06F",count:2,unitGrowth:{level:6,trait:"hp",elite:"guts"}});
      expect(event.rewards.unitRewards[0].plugins[0]).toBe("frame");
      expect(event.rewards.pluginInventory).toEqual({ frame: 3 });
      expect(event.rewards.itemInventory).toEqual({ "0079t1-token": 123 });
      await expect(page.locator("#detail")).toContainText("0079年代补给代币：×123");
      expect(event.rewards.kits).toBeUndefined();
      expect(event.stockConfigurations).toBeUndefined();
      await page
        .locator('#stockRewards [data-unit-id="MS_06F"]')
        .getByRole("button", { name: "编辑", exact: true })
        .click();
      await page.locator("#rewardChassisCount").fill("8");
      await page.locator("#cancelRewardConfig").click();
      await expect(page.locator('#stockRewards [data-unit-id="MS_06F"]')).toContainText("机体 ×2");
      await page.locator("#money").fill("765");
      await page.locator("#supplyTokens").fill("456");
      await page
        .locator('#stockRewards [data-unit-id="MS_06F"]')
        .getByRole("button", { name: "编辑", exact: true })
        .click();
      await page.locator("#rewardChassisCount").fill("4");
      await page.locator("#confirmRewardConfig").click();
      await page.locator("#saveCopy").click();
      await expect(page.locator("#status")).toContainText("活动修改已保存");
      expect(app.activities.adminSnapshot().activities.at(-1).id).toBe(event.id);
      expect(app.activities.adminSnapshot().activities.at(-1).rewards.money).toBe(765);
      expect(app.activities.adminSnapshot().activities.at(-1).rewards.itemInventory).toEqual({ "0079t1-token": 456 });
      expect(app.activities.adminSnapshot().activities.at(-1).rewards.unitRewards[0].count).toBe(4);
      await page.reload();
      await page.locator("#activities button").filter({ hasText: "Configurable stock" }).click();
      await expect(page.locator("#money")).toHaveValue("765");
      await expect(page.locator("#supplyTokens")).toHaveValue("456");
      await expect(page.locator('#pluginRewards input')).toHaveValue('3');
      await expect(page.locator('#stockRewards [data-unit-id="MS_06F"]')).toContainText("机体 ×4");
      await page.locator("#addRentalStock").click();
      await page.locator("#rewardUnitFaction").selectOption("");
      await page.locator("#rewardUnitEra").selectOption("");
      await page.locator("#rewardUnitType").selectOption("");
      await choose("RGM_79");
      await page.locator("#rewardUnitLevel").selectOption("6");
      await expect(page.locator("#rewardRentalPlugins select")).toHaveCount(8);
      await expect(page.locator("#rewardRentalPlugins select:disabled")).toHaveCount(0);
      await expect(page.locator("#rewardUnitTrait")).toHaveValue("");
      await expect(page.locator("#rewardUnitElite")).toHaveValue("");
      await page.locator("#rewardRentalUses").fill("3");
      await page.locator("#rewardRentalPlugins select").nth(0).selectOption("frame");
      await page.locator("#confirmRewardConfig").click();
      await page.locator("#saveCopy").click();
      await expect(page.locator("#status")).toContainText("活动修改已保存");
      const rental=app.activities.adminSnapshot().activities.at(-1).rewards.rentals[0];
      expect(rental).toMatchObject({unitId:"RGM_79",uses:3,unitGrowth:{level:6,trait:null,elite:null}});
      await page.locator("#newActivity").click();
      await expect(page.locator("#stockRewards .reward-summary")).toHaveCount(0);
      await expect(page.locator('#pluginRewards input')).toHaveCount(0);
      await expect(page.locator("#money")).toHaveValue("0");
      await expect(page.locator("#supplyTokens")).toHaveValue("0");
      await expect(page.locator("#addKitStock")).toHaveCount(0);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  });
