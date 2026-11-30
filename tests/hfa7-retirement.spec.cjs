const {test,expect}=require('@playwright/test'),{pathToFileURL}=require('node:url'),path=require('node:path');
test('old heavy stock disappears on load and import, new supply stock and parts remain',async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.evaluate(()=>{
  const save=ProfileSave.exportData();save.economy=Economy.initial('EFSF');
  save.economy.storage.units.push({id:'retired-heavy',unitId:'HFA_78_3',kitId:'default',slot:20,plugins:['frame']});
  save.economy.storage.deliveries.push({unitId:'HFA_78_3',kitId:'default',plugins:['antenna']},{unitId:'HFA_78_3_SUPPLY',kitId:'default'});
  save.economy.inventory.HFA_78_3=1;save.economy.licenses.HFA_78_3=true;save.economy.pluginInventory={frame:1,antenna:1};
  save.formations.PMC={version:3,index:0,squads:[{name:'Retired',units:[{stockId:'retired-heavy',unitId:'HFA_78_3',kitId:'default'}]}]};
  localStorage.setItem('retirement-test-profile',JSON.stringify(save));
  localStorage.setItem(Economy.key,SaveCodec.stringify(save.economy));
  localStorage.setItem('slg-formations-v1.PMC',JSON.stringify(save.formations.PMC));
 });
 await page.reload();await page.waitForFunction(()=>assetsReady);
 const check=()=>page.evaluate(()=>{const e=Economy.snapshot();return {error:Economy.storageIssue(),old:[...e.storage.units,...e.storage.ships,...e.storage.deliveries].some(i=>i.unitId==='HFA_78_3'),new:e.storage.deliveries.some(i=>i.unitId==='HFA_78_3_SUPPLY'),frame:Economy.pluginQuantity('frame'),antenna:Economy.pluginQuantity('antenna'),license:!!e.licenses.HFA_78_3};});
 expect(await check()).toMatchObject({old:false,new:true,frame:1,antenna:1,license:false});
 await page.evaluate(()=>ProfileSave.importData(JSON.parse(localStorage.getItem('retirement-test-profile'))));
 await page.reload();await page.waitForFunction(()=>assetsReady);
 expect(await check()).toMatchObject({old:false,new:true,frame:1,antenna:1,license:false});
 expect(await page.evaluate(()=>ProfileSave.exportData().formations.PMC.squads[0].units)).toEqual([]);
 expect(errors).toEqual([]);
});
