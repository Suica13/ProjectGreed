const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
test('EFSF UC0079 T2 catalog renders every matching unit with valid default equipment',async({page})=>{
 test.setTimeout(120000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 expect(await page.evaluate(()=>Rules.catalog.prefabs.filter(p=>p.weaponKits?.length).filter(p=>{
  const kit=Economy.defaultKit(p.id)||p.weaponKits[0].id;
  return !UnitModels[p.id+'__'+kit]||!SpriteRenderer.models[p.id+'__'+kit];
 }).map(p=>p.id))).toEqual([]);
 await page.locator('#profileCompanyName').fill('Catalog regression');
 await page.locator('#profileOnboardingConfirm').click();
 await expect(page.locator('#profileOnboarding')).not.toBeVisible();
 await page.evaluate(()=>MenuShell.go('encyclopedia'));
 await page.locator('#encyclopediaFaction').selectOption('EFSF');
 await page.locator('#encyclopediaEra').selectOption('UC_0079_T2');
 const expected=await page.evaluate(()=>Rules.catalog.prefabs.filter(p=>(p.availableFactions||[p.faction]).includes('EFSF')&&p.tags.includes('UC_0079_T2')).length);
 expect(expected).toBeGreaterThan(0);
 await expect(page.locator('.encyclopedia-unit')).toHaveCount(expected);
 for(const id of ['RX_81LA','RX_81AS']){
  await page.evaluate(id=>Formation.previewUnit(id),id);
  await expect(page.locator('#formationUnitDetail')).toBeVisible();
  await page.locator('#closeFormationDetail').click();
 }
 expect(errors).toEqual([]);
});
