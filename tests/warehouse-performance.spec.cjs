const {test,expect}=require('@playwright/test'),{pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
async function seed(page,mixed=true){
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.evaluate(mixed=>{
  const v=Economy.initial();v.onboardingPending=false;v.startingFaction='EFSF';v.baseFacilities={version:2,levels:{hq:5,factory:5,giantFactory:5,beacon:3,academy:5},bonusSlots:{units:90,ships:0}};
  const ids=Object.keys(Economy.catalog.baseModels).filter(id=>{const m=UnitModels[id+'__'+Economy.defaultKit(id)];return m&&!m.formOnly&&!m.facility&&!m.disabled&&!m.wip&&Warehouse.category(m)==='units'});
  v.inventory={Medea:1};for(let i=0;i<199;i++){const id=mixed?ids[i%ids.length]:'RGM_79';v.inventory[id]=(v.inventory[id]||0)+1;}v.storage=Warehouse.empty();const s=Economy.validate(v);let index=0;
  for(const u of [...s.storage.units,...s.storage.ships]){u.unitGrowth={level:6,experience:0,trait:UnitGrowth.traits[index++%UnitGrowth.traits.length].id,elite:'cognitive_filter'};
   const m=UnitModels[u.unitId+'__'+u.kitId],chosen=[];for(const p of UnitPlugins.catalog){if(chosen.length===6)break;try{UnitPlugins.normalize([...chosen,p.id],m,u.unitGrowth);chosen.push(p.id)}catch{}}
   u.plugins=chosen;for(const id of chosen)s.pluginInventory[id]=(s.pluginInventory[id]||0)+1;const model=UnitPlugins.apply(m,chosen,u.unitGrowth);u.hp=model.hp;u.en=model.en;}
  localStorage.setItem(Economy.key,SaveCodec.stringify(Economy.validate(s)));localStorage.setItem('projectgreed.progress-reset.v1','2');
  if(!mixed)localStorage.setItem('projectgreed.formation-editor-style','free');
 },mixed);
 await page.reload();await page.waitForFunction(()=>assetsReady);
}
for(const cpu of [1,4])test(`200 equipped chassis performance at CPU ${cpu}x`,async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:390,height:844});const errors=[];page.on('pageerror',e=>errors.push(e.message));await seed(page);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
 const result=await page.evaluate(async()=>{
  const results={},measure=async(fn,n=7)=>{const a=[];for(let i=0;i<n;i++){const t=performance.now();fn();a.push(performance.now()-t);await new Promise(r=>requestAnimationFrame(r));}a.sort((a,b)=>a-b);return {median:a[Math.floor(a.length/2)],max:a.at(-1)}};
  results.snapshot=await measure(()=>Economy.snapshot());results.connectionProfile=await measure(()=>JSON.stringify({...Economy.connectionProfile(),storedUnits:Economy.storedUnits()}));results.save=await measure(()=>Economy.transact({money:0,supplies:0}));
  for(const view of ['warehouse','formation','contactAchievements']){const a=[];for(let i=0;i<3;i++){MenuShell.go('menu');const t=performance.now();MenuShell.go(view);a.push(performance.now()-t);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}a.sort((a,b)=>a-b);results[view]={median:a[1],max:a.at(-1)}}
  const calls={},original=Economy.snapshot;for(const view of ['warehouse','formation','contactAchievements']){MenuShell.go('menu');let n=0;Economy.snapshot=(...a)=>{n++;return original(...a)};try{MenuShell.go(view)}finally{Economy.snapshot=original}calls[view]=n;}
  MenuShell.go('menu');let hiddenMutations=0;const observer=new MutationObserver(m=>hiddenMutations+=m.length);observer.observe(byId('contactScreen'),{subtree:true,childList:true});Economy.transact({money:0});await Promise.resolve();observer.disconnect();
  return {results,calls,hiddenMutations,count:Economy.storedUnits().length};
 });
 expect(result.count).toBe(200);expect(result.hiddenMutations).toBe(0);for(const n of Object.values(result.calls))expect(n).toBeLessThan(20);expect(errors).toEqual([]);
 fs.mkdirSync('tmp/verification/reports',{recursive:true});fs.writeFileSync(`tmp/verification/reports/warehouse-200-optimized-${cpu}.json`,JSON.stringify(result,null,2));
});
test('stock pages keep selection visible, reset on search and add the exact second-page chassis',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:390,height:844});await seed(page,false);
 await page.evaluate(()=>MenuShell.go('formation'));await page.locator('#openFormationPicker').click();
 const list=page.locator('#formationCatalog');await expect(list.locator('.catalog-unit')).toHaveCount(20);
 const first=await list.locator('.catalog-unit').first().getAttribute('data-stock-id');
 await page.locator('#formationCatalogNext').click();await expect(page.locator('#formationCatalogPager')).toContainText('2 / 10');
 const selected=list.locator('.catalog-unit[aria-selected="true"]'),id=await selected.getAttribute('data-stock-id');expect(id).not.toBe(first);
 await selected.click();await page.locator('#addFormationUnit').click();
 // Reopen the picker and locate the same physical chassis, now marked as assigned.
 if(await page.locator('#formationUnitPicker').isHidden())await page.locator('#openFormationPicker').click();
 if(!(await list.locator(`[data-stock-id="${id}"]`).count()))await page.locator('#formationCatalogNext').click();
 await expect(list.locator(`[data-stock-id="${id}"]`)).toHaveAttribute('aria-disabled','true');
 await page.locator('#formationSearch').fill('Medea');await expect(list.locator('.catalog-unit')).toHaveCount(1);await expect(page.locator('#formationCatalogPager')).toBeHidden();
 await page.locator('#formationSearch').fill('');await expect(page.locator('#formationCatalogPager')).toContainText('1 / 10');
 await page.screenshot({path:'tmp/verification/screenshots/warehouse-picker-paged.png'});
});
test('lazy contact pages refresh on entry and paged cargo still respects carrier capacity',async({page})=>{
 test.setTimeout(120000);page.setDefaultTimeout(10000);await page.setViewportSize({width:390,height:844});await seed(page,false);
 await page.evaluate(()=>MenuShell.go('contactMerchants'));
 await expect(page.locator('.merchant-card')).toHaveCount(5);
 const availability=await page.evaluate(()=>{const s=Economy.snapshot();return Economy.merchants.map(m=>({id:m.id,available:ContactTasks.available(s,m.id)}))});
 for(const m of availability)await expect(page.locator(`[data-merchant-id="${m.id}"] .merchant-portrait`)).toBeEnabled({enabled:m.available});
 await page.evaluate(()=>MenuShell.go('formation'));await page.locator('#formationEditorStyle').selectOption('standard');await page.locator('#openFormationPicker').click();
 await expect(page.locator('#formationCatalog .catalog-unit')).toHaveCount(1);await page.locator('#addFormationUnit').click();
 if(await page.locator('#formationUnitPicker').isVisible())await page.locator('#closeFormationPicker').click();
 const cargo=page.locator('[data-add-hangar-carrier="0"]').first();
 if(!(await cargo.isVisible()))await page.locator('[data-manage-cargo="0"]').click();
 await cargo.click();await expect(page.locator('#formationCatalog .catalog-unit')).toHaveCount(20);await page.locator('#formationCatalogNext').click();
 const id=await page.locator('#formationCatalog .catalog-unit[aria-selected="true"]').getAttribute('data-stock-id');await page.locator('#addFormationUnit').click();
 if(await page.locator('#formationUnitPicker').isVisible())await page.locator('#closeFormationPicker').click();
 await page.locator('#shellMissions').click();
 const entries=await page.evaluate(()=>Formation.current());expect(entries).toHaveLength(2);expect(entries[1].stockId).toBe(id);expect(entries[1].preload.carrierIndex).toBe(0);
 await page.evaluate(()=>MenuShell.go('contactMerchants'));await expect(page.locator('.merchant-card')).toHaveCount(5);
});
