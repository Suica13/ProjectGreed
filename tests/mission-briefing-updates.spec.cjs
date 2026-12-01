const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

for (const width of [1440, 390]) {
  test(`mission briefing ignores routine rounds but announces new orders at ${width}px`, async ({ page }) => {
    test.setTimeout(60000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height: 950 });
    await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
    const panel = page.locator('#operationBriefing');
    for (const mapId of ['mission_bunker_coastal', 'mission_sleepless_raid', 'mission_shuttle_defense', 'mission_efsf_19']) {
      await page.evaluate(mapId => {
        const map = Rules.getMap(mapId);
        window.briefingFixture = {
          started: true, matchId: `briefing-${mapId}`, settings: { mode: 'mission' }, phase: 'idle',
          game: { mapId, tiles: map.tiles, round: 1, winner: null, units: [], mission: {
            protect: [...map.mission.protect], fired: [],
            objectives: { victory: [{ kind: 'all_enemies', current: 0, total: 12 }],
              failure: [{ kind: 'pmc_destroyed', current: 0, total: 3 }] },
          } },
        };
        window.briefingSounds = 0;
        GameAudio.play = key => { if (key === 'sonarSound') window.briefingSounds++; };
        BriefingUI.receive(structuredClone(briefingFixture));
      }, mapId);
      await expect(panel).toBeVisible();
      await panel.locator('footer button.primary').click();
      for (let round = 2; round <= 4; round++) {
        await page.evaluate(round => {
          const s = briefingFixture;
          s.game.round = round;
          s.game.mission.fired.push(`reinforcements-${round}`);
          s.game.mission.objectives.victory[0].current++;
          s.game.mission.objectives.victory[0].total += 5;
          s.game.mission.objectives.failure[0].total++;
          s.game.mission.choices = { incidental: String(round) };
          BriefingUI.receive(structuredClone(s));
        }, round);
        // Allow the automatic-opening timer to run before asserting absence.
        await page.waitForTimeout(180);
        await expect(panel).toBeHidden();
      }
      expect(await page.evaluate(() => briefingSounds)).toBe(1);
      await page.evaluate(() => {
        briefingFixture.game.mission.objectives.failure.push({ kind: 'protected_destroyed', unitId: 'RGM_79', current: 0, total: 1 });
        briefingFixture.game.mission.dialogue = { id: 'orders' };
        BriefingUI.receive(structuredClone(briefingFixture));
      });
      await page.waitForTimeout(180);
      await expect(panel).toBeHidden();
      await page.evaluate(() => {
        briefingFixture.game.mission.dialogue = null;
        BriefingUI.receive(structuredClone(briefingFixture));
      });
      await expect(panel).toBeVisible();
      expect(await page.evaluate(() => briefingSounds)).toBe(2);
      await panel.locator('footer button.primary').click();
      await page.evaluate(() => {
        briefingFixture.game.mission.extractionOpen = true;
        BriefingUI.receive(structuredClone(briefingFixture));
      });
      await expect(panel).toBeVisible();
      await panel.locator('footer button.primary').click();
      await page.evaluate(() => BriefingUI.open(briefingFixture, { sound: false }));
      await expect(panel.locator('.briefing-goal').filter({ hasText: '3/27' })).toHaveCount(1);
      await panel.locator('footer button.primary').click();
      expect(await page.evaluate(() => briefingSounds)).toBe(3);
      await page.evaluate(() => {
        briefingFixture.game.mission.objectives.victory.push({ kind: 'survive', current: 4, total: 20 });
        BriefingUI.receive(structuredClone(briefingFixture));
      });
      await expect(panel).toBeVisible();
      await panel.locator('footer button.primary').click();
      await page.evaluate(() => {
        briefingFixture.game.mission.objectives.victory[1].total = 25;
        BriefingUI.receive(structuredClone(briefingFixture));
      });
      await expect(panel).toBeVisible();
      await panel.locator('footer button.primary').click();
      expect(await page.evaluate(() => briefingSounds)).toBe(5);
    }
    expect(errors).toEqual([]);
  });
}
