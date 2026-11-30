const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
for (const [language, width] of [['en', 1440], ['ja', 390]]) {
  test(`contact task details and token rewards in ${language}`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 950 });
    await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
    await page.waitForFunction(() => assetsReady);
    await page.locator('#profileCompanyName').fill('Translation Test');
    await page.locator('#profileOnboarding input[value="EFSF"]').check();
    await page.locator('#profileOnboardingConfirm').click();
    await page.evaluate(() => {
      const profile = ProfileSave.encodeData();
      profile.economy.contactTasks = ContactTasks.tasks.map(t => ({ id: t.id, status: 'accepted', progress: 0, progressVersion: t.progressVersion }));
      ProfileSave.importData(profile);
    });
    await page.reload();
    await page.waitForFunction(() => assetsReady);
    await page.evaluate(l => { I18n.setLanguage(l); ContactUI.open('contactTasks'); }, language);
    for (const id of await page.evaluate(() => ContactTasks.tasks.map(t => t.id))) {
      const card = page.locator(`#contactTasks [data-task-id="${id}"]`);
      if (!(await card.isVisible())) await page.locator(`#contactTasks [aria-controls="contact-task-group-accepted-${id.split('-')[0]}"]`).click();
      await card.click();
      const expected = await page.evaluate(id => {
        const t = ContactTasks.byId.get(id);
        return { name: I18n.text(t.name), description: I18n.text(t.description) };
      }, id);
      await expect(page.locator('#contactTasks h3.contact-task-title')).toContainText(expected.name);
      await expect(page.locator('#contactTasks .contact-task-description')).toHaveText(expected.description);
      if (id.includes('-token-')) {
        await expect(page.locator('#contactTasks .contact-token-unlock')).toContainText(language === 'en' ? 'Supply Token' : '補給トークン');
      }
    }
    for (const id of ['shellLobby', 'shellHangar', 'shellFormation', 'shellWarehouse', 'shellPilots', 'shellFacilities', 'shellItemStorage', 'shellProduction', 'shellMissions', 'shellContactMerchants', 'shellContactSupply', 'shellCatalog', 'shellDevelopment', 'shellEncyclopedia', 'shellSettings']) {
      await page.locator('#' + id).click();
      await page.evaluate(() => I18n.refresh());
      const leftovers = await page.evaluate(language => {
        const rows = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (node.parentElement.closest('script,style,input,textarea,[data-i18n-ignore]')) continue;
          const text = node.textContent.trim();
          // Japanese shares kanji with Chinese, but these simplified forms are
          // not Japanese UI text. Exact task/part translations are checked separately.
          const untranslated = language === 'en' ? /[\u3400-\u9fff]/ : /[这该为从时个击军战舰驾驶员奖锁买发动伤强载队围级经验资阶设选闭开关护卫联络务]/;
          if (untranslated.test(text)) rows.push(text);
        }
        return [...new Set(rows)];
      }, language);
      expect(leftovers, id).toEqual([]);
    }
  });
}
