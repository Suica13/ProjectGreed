const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url');const path=require('node:path');
test('portable import reconciles legacy and stale formation plugin slots without losing parts',async({page})=>{
 test.setTimeout(120000);
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 const result=await page.evaluate(()=>{
  const save=ProfileSave.exportData();save.economy=Economy.initial('EFSF');
  const item=save.economy.storage.units[0],model=Rules.models[item.unitId+'__'+item.kitId];
  const parts=UnitPlugins.catalog.filter(p=>!p.shipOnly&&!p.factionOnly&&!p.msOnly).slice(0,3).map(p=>p.id);
  delete item.unitGrowth;item.plugins=parts;save.economy.pluginInventory=Object.fromEntries(parts.map(id=>[id,1]));
  const entry={unitId:item.unitId,kitId:item.kitId,stockId:item.id,plugins:parts};
  save.formations.PMC={version:3,index:0,squads:[{name:'Legacy',units:[entry]}]};
  let rejected=false;try{Rules.validateFleetFormation([entry],Infinity,Rules.catalog.formation.maxUnits);}catch(e){rejected=e.message.includes('零件槽位尚未解锁');}
  const clean=ProfileSave.validate(save),unit=clean.economy.storage.units[0],formation=clean.formations.PMC.squads[0].units[0];
  const stale=structuredClone(clean);stale.formations.PMC.squads[0].units[0].plugins=parts;
  const reconciled=ProfileSave.validate(stale);
  const unlinked=structuredClone(save);delete unlinked.formations.PMC.squads[0].units[0].stockId;
  const legacyUnlinked=ProfileSave.validate(unlinked);
  ProfileSave.importData(save);
  return {rejected,parts,installed:unit.plugins.filter(Boolean),formation:formation.plugins.filter(Boolean),counts:clean.economy.pluginInventory,
   available:Economy.pluginQuantity(parts[1]),stale:reconciled.formations.PMC.squads[0].units[0].plugins.filter(Boolean),
   unlinked:legacyUnlinked.formations.PMC.squads[0].units[0].plugins.filter(Boolean),idempotent:JSON.stringify(clean)===JSON.stringify(ProfileSave.validate(clean))};
 });
 expect(result.rejected).toBe(true);expect(result.installed).toEqual(result.parts.slice(0,2));
 expect(result.formation).toEqual(result.installed);expect(result.stale).toEqual(result.installed);expect(result.unlinked).toEqual(result.installed);
 expect(result.counts[result.parts[2]]).toBe(1);expect(result.idempotent).toBe(true);
 await page.reload();await page.waitForFunction(()=>assetsReady);
 expect(await page.evaluate(()=>Economy.storageIssue())).toBeFalsy();
 expect(await page.evaluate(id=>Economy.pluginQuantity(id),result.parts[2])).toBe(1);
});
