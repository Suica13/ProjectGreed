const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path'),P=require('../shared/pilots');
test('warehouse ACE assignment unlocks production once with an image above the message on mobile',async({page})=>{
 test.setTimeout(120000);page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:390,height:844});
 const pilot=P.createAce('Pilot_EFSF_0079_N_ACE_YUU');
 await page.addInitScript(p=>{
  localStorage.setItem('projectgreed.progress-reset.v1','2');
  localStorage.setItem('projectgreed.custom-pilots.v3.shared',JSON.stringify({pilots:[p],awards:[]}));
 },pilot);
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Unlock Test');
 await page.locator('#profileOnboardingConfirm').click();
 await expect(page.locator('#profileOnboarding')).not.toBeVisible();
 const slot=await page.evaluate(()=>{
  I18n.setLanguage('zh');
  Economy.creditActivity({id:'special-fixture',matchId:'fixture',money:1000000,supplies:1000000,inventory:{RX_79_BD_2:1}});
  Economy.receiveDeliveries();return Economy.snapshot().storage.units.find(i=>i.unitId==='RX_79_BD_2').slot;
 });
 await page.locator('#shellHangar').click();await page.locator(`.warehouse-bay[data-slot="${slot}"]`).click();
 await page.locator('#warehouseAssignPilot').click();
 await page.locator(`.warehouse-pilot-choice[data-pilot-id="${pilot.id}"]`).click();
 const dialog=page.locator('#gameDialog');await expect(dialog).toContainText('已解锁');
 await expect(dialog).toContainText('三号机');
 const image=dialog.locator('img');await expect(image).toBeVisible();
 expect(await image.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
 const ib=await image.boundingBox(),mb=await dialog.locator('#gameDialogMessage').boundingBox();expect(ib.y+ib.height).toBeLessThanOrEqual(mb.y);
 await page.screenshot({path:'tmp/verification/screenshots/special-unit-unlock-mobile.png'});
 await dialog.getByRole('button',{name:'关闭',exact:true}).last().click();await expect(dialog).not.toBeVisible();
 expect(await page.evaluate(()=>Economy.mayProduce('RX_79_BD_3','PMC'))).toBe(true);
 await page.reload();await page.waitForFunction(()=>assetsReady);await expect(dialog).not.toBeVisible();
 expect(await page.evaluate(()=>Economy.hasLicense('RX_79_BD_3'))).toBe(true);expect(errors).toEqual([]);
});
test('reserve magazine preview changes shell damage and Zock renders an irradiation beam',async({page})=>{
 test.setTimeout(120000);await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 const result=await page.evaluate(async()=>{
  const u=Rules.makeUnit({unitId:'RGM_79',kitId:'machine_gun'},0,0,{x:1,y:1});
  const text=()=>{const w=Rules.modelOf(u).weapons.find(w=>w.type==='shell');return WeaponInfo.summary(w,{unit:u}).querySelector('.weapon-total-damage').textContent;};
  const before=text();u.plugins=['reserve_magazine'];const after=text();
  game=Rules.create(false,9,[[{unitId:'MSM_10',kitId:'standard'}],[{unitId:'RGM_79',kitId:'machine_gun'}]],false,{costLimit:99999,unitCostLimit:99999,fogMode:'disabled'});
  game.tiles.forEach(row=>row.fill('plain'));const [a,b]=game.units;Object.assign(a,{x:4,y:8});Object.assign(b,{x:7,y:8});
  await SpriteRenderer.ensureAssets(SpriteRenderer.battleKeys(game));
  const s=Rules.unitSkills(a).find(s=>s.type==='irradiation'),e=Rules.useSkill(game,a,s.id,5,8);
  const canvas=document.createElement('canvas');canvas.width=900;canvas.height=600;const ctx=canvas.getContext('2d');let draws=0;
  const draw=ctx.drawImage.bind(ctx);ctx.drawImage=(...args)=>{draws++;draw(...args)};
  IrradiationFX.reset();IrradiationFX.start({...e,id:'zock-test'});const position=(x,y)=>({x:x*40,y:y*40});
  IrradiationFX.draw(ctx,1000,position,40);IrradiationFX.draw(ctx,1000+s.chargeSeconds*1000+400,position,40);
  const visible=ctx.getImageData(0,0,900,600).data.some((v,i)=>i%4===3&&v>0);IrradiationFX.reset();
  document.body.replaceChildren(canvas);return {before,after,draws,visible,name:s.name};
 });
 expect(result.after).not.toBe(result.before);expect(result.draws).toBeGreaterThanOrEqual(4);expect(result.visible).toBe(true);expect(result.name).toBe('声子增幅炮');
 await page.screenshot({path:'tmp/verification/screenshots/zock-irradiation.png'});
});
