const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
test('reduced chassis XP threshold upgrades physical stock and retains surplus',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 await page.evaluate(()=>localStorage.setItem(Economy.key,SaveCodec.stringify(Economy.initial('EFSF'))));
 await page.reload();await page.waitForFunction(()=>assetsReady);
 const result=await page.evaluate(()=>{
  const item=Economy.snapshot().storage.units[0],base=UnitModels[item.unitId+'__'+item.kitId];
  const cost=Math.round(base.cost*1.5);
  Economy.creditAward({id:'half-xp',matchId:'half-xp',money:0,supplies:0,unitExperience:[{stockId:item.id,points:cost+3}]});
  const updated=Economy.snapshot().storage.units.find(u=>u.id===item.id);
  WarehouseUI.openItem(item.id);
  return {id:item.id,level:updated.unitGrowth.level,xp:updated.unitGrowth.experience,next:UnitGrowth.required(updated.unitGrowth,base),expected:Math.round(base.cost*4.5)};
 });
 expect(result.level).toBe(2);expect(result.xp).toBe(3);expect(result.next).toBe(result.expected);
 await expect(page.locator('.warehouse-detail-status .unit-experience')).toContainText(`Lv2 3/${result.expected}`);
 await page.reload();await page.waitForFunction(()=>assetsReady);
 expect(await page.evaluate(id=>Economy.snapshot().storage.units.find(u=>u.id===id).unitGrowth,result.id)).toMatchObject({level:2,experience:3});
});
