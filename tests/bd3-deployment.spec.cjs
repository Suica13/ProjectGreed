const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

for (const width of [1600, 390]) {
  test(`owned BD2 converts to deployable BD3 in 0079 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
    const result = await page.evaluate(() => {
      const entry = {
        unitId: 'RX_79_BD_2', kitId: Economy.defaultKit('RX_79_BD_2'),
        customPilot: PilotSystem.createAce('Pilot_EFSF_0079_N_ACE_YUU'),
      };
      const restrictions = {
        characterFaction: 'PMC', allowedEras: ['UC_0079_T1'],
        technologyCaps: Object.fromEntries(Rules.factions.map(f => [f, 99999])),
        licenses: { RX_79_BD_2: true },
        ownedStock: { inventory: { RX_79_BD_2: 1 } },
      };
      return {
        model: Rules.formationModel(entry).prefabId,
        disabled: Rules.planFormation([entry], Infinity, restrictions).disabled,
        limited: Rules.planFormation([entry], Infinity, { ...restrictions, technologyCaps: {} }).reasons[0],
      };
    });
    expect(result).toEqual({ model: 'RX_79_BD_3', disabled: [], limited: 'technology_limit' });
  });
}
