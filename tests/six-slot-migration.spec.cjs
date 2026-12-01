const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [1440,390])test(`legacy level six plugins unload and UI shows six slots at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:950});
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 const id=await page.evaluate(()=>{
  const save=Economy.initial('EFSF'),item=save.storage.units[0];
  item.unitGrowth={level:6,experience:0,trait:null,elite:null};
  item.plugins=[null,null,null,null,null,null,'frame','generator'];
  save.pluginInventory={frame:1,generator:1};
  localStorage.setItem(Economy.key,SaveCodec.stringify(save));return item.id;
 });
 await page.reload();await page.waitForFunction(()=>assetsReady);
 const result=await page.evaluate(id=>{
  const item=Economy.snapshot().storage.units.find(i=>i.id===id);
  WarehouseUI.openItem(id);
  return {slots:item.plugins,frame:Economy.pluginQuantity('frame'),generator:Economy.pluginQuantity('generator')};
 },id);
 expect(result).toEqual({slots:Array(8).fill(null),frame:1,generator:1});
 await expect(page.locator('.warehouse-plugin-slot')).toHaveCount(6);
 await expect(page.locator('.warehouse-plugin-slot:disabled')).toHaveCount(0);
});
