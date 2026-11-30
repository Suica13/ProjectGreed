const {test,expect}=require('@playwright/test'),{pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [1440,390])test(`categorized pixel parts and warehouse sale at ${width}px`,async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width,height:960});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.evaluate(()=>{
  const profile=Economy.initial('EFSF');profile.pluginInventory=Object.fromEntries(UnitPlugins.catalog.map(p=>[p.id,1]));profile.pluginInventory.frame=3;
  localStorage.setItem(Economy.key,SaveCodec.stringify(profile));
 });
 await page.reload();await page.waitForFunction(()=>assetsReady);
 await page.evaluate(()=>{
  I18n.setLanguage('zh');Economy.creditActivity({id:'sale-ui',matchId:'sale-ui',money:0,supplies:0,inventory:{RGM_79:1}});Economy.receiveDeliveries();
  const item=Economy.snapshot().storage.units.find(u=>u.unitId==='RGM_79');Economy.setStoredPlugin(item.id,0,'frame');ItemStorageUI.open();
 });
 await expect(page.locator('.item-storage-grid [data-plugin-id]')).toHaveCount(53);
 await expect(page.locator('.item-storage-grid .plugin-category-badge')).toHaveCount(53);
 expect(await page.locator('.item-storage-grid .plugin-category-badge').evaluateAll(tags=>new Set(tags.map(tag=>getComputedStyle(tag).backgroundColor)).size)).toBe(5);
 expect(await page.locator('.item-storage-grid img').evaluateAll(images=>images.every(img=>img.complete&&img.naturalWidth===32&&img.naturalHeight===32))).toBe(true);
 await page.locator('#warehousePartCategory').selectOption('防御');
 await expect(page.locator('.item-storage-grid [data-plugin-id="antenna"]')).toHaveCount(0);
 await page.locator('.item-storage-grid [data-plugin-id="frame"]').click();
 const before=await page.evaluate(()=>Economy.snapshot().money);
 await page.locator('.plugin-sale input').fill('2');await page.locator('#sellStoredPlugin').click();
 await page.getByRole('button',{name:'取消',exact:true}).click();expect(await page.evaluate(()=>Economy.snapshot().money)).toBe(before);
 await page.locator('#sellStoredPlugin').click();await page.getByRole('button',{name:'确认',exact:true}).click();
 await expect(page.locator('#sellStoredPlugin')).toBeDisabled();
 expect(await page.evaluate(()=>({money:Economy.snapshot().money,count:Economy.snapshot().pluginInventory.frame}))).toEqual({money:before+500,count:1});
 await page.locator('#warehousePartCategory').selectOption('');
 await page.locator('#itemStorageScreen').screenshot({path:`tmp/verification/screenshots/plugin-icons-${width}.png`});
 await page.reload();await page.waitForFunction(()=>assetsReady);
 expect(await page.evaluate(()=>Economy.snapshot().pluginInventory.frame)).toBe(1);
 await page.evaluate(()=>{ItemStorageUI.open();I18n.setLanguage('en');});
 await expect(page.locator('#warehousePartCategory')).toHaveAttribute('aria-label','Part category');
 expect(errors).toEqual([]);
});
