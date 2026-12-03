const {test,expect}=require('@playwright/test'),{pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [390,1440])test(`achievement tab, progress and permanent reward at ${width}px`,async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width,height:900});await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Achievements');await page.locator('#profileOnboardingConfirm').click();
 await page.evaluate(()=>{I18n.setLanguage('zh');Economy.creditAward({id:'achievement-browser',matchId:'browser',kind:'result',money:0,supplies:0,achievementProgress:[{id:'pmc',amount:1},{id:'veteran',amount:40},{id:'no-loss',amount:1}]});MenuShell.go('contactAchievements');});
 await expect(page.locator('#contactAchievements')).toBeVisible();await expect(page.locator('#shellContactAchievements')).toHaveText('成就');await expect(page.locator('.achievement-card')).toHaveCount(33);
 await expect(page.locator('[data-achievement="veteran"] progress')).toHaveAttribute('value','40');
 await expect(page.locator('[data-achievement="normal"]')).toContainText('一般单位');
 const pmc=page.locator('[data-achievement="pmc"]');await pmc.getByRole('button',{name:'领取奖励'}).click();
 await expect(pmc.getByRole('button',{name:'已领取'})).toBeDisabled();expect(await page.evaluate(()=>Economy.snapshot().itemInventory['0079t1-token'])).toBe(10);
 const before=await page.evaluate(()=>Economy.snapshot().storage.slots.units);await page.locator('[data-achievement="no-loss"]').getByRole('button',{name:'领取奖励'}).click();
 expect(await page.evaluate(()=>Economy.snapshot().storage.slots.units)).toBe(before+5);
 expect(await page.locator('#contactAchievements').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await page.locator('[data-achievement="pmc"]').scrollIntoViewIfNeeded();await page.screenshot({path:`tmp/verification/screenshots/achievements-${width}.png`});
 await page.reload();await page.waitForFunction(()=>assetsReady);await page.evaluate(()=>MenuShell.go('contactAchievements'));
 await expect(page.locator('[data-achievement="pmc"] button')).toHaveText('已领取');expect(errors).toEqual([]);
});
