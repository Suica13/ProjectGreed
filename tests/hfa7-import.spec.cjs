const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
test('Heavy seventh preview, both directions and irradiation load without errors',async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.stack));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 expect(await page.evaluate(()=>{const w=UnitModels.RX_78SP__kit_0.weapons.find(w=>w.special?.type==='snipe');return [w.damagePerShot,w.min,w.max];})).toEqual([30000,3,8]);
 expect(await page.evaluate(()=>['RX_78_7__kit_0','FA_78_3__kit_0','HFA_78_3_SUPPLY__default'].map(id=>UnitModels[id].cost))).toEqual([1100,1250,3250]);
 expect(await page.evaluate(()=>{const m=UnitModels.HFA_78_3_SUPPLY__default;return [m.move,m.mobility,m.accuracy,m.shield.hp,m.partStructuralStrength,m.attackBonuses.shooting,m.attackBonuses.melee];})).toEqual([5,150,160,10000,200,75,45]);
 await expect(page.locator('#profileOnboarding')).toBeVisible();
 await page.locator('#profileCompanyName').fill('GN移植验证');
 await page.locator('#profileOnboardingConfirm').click();
 await expect(page.locator('#profileOnboarding')).not.toBeVisible();
 await page.evaluate(()=>{I18n.setLanguage('zh');document.querySelector('#encyclopediaSearch').value='HFA_78_3_SUPPLY';MenuShell.go('encyclopedia');});
 await page.locator('#encyclopediaFaction').selectOption('EFSF');
 await expect(page.locator('.encyclopedia-unit')).toHaveCount(1);

 for(const id of ['HFA_78_3_SUPPLY']) {
  await page.evaluate(id=>Formation.previewUnit(id),id);
  await expect(page.locator('#formationUnitDetail')).toBeVisible();
  await page.waitForFunction(()=>SpriteRenderer.modelsReady([document.querySelector('#formationDetailPreview').dataset.previewModel]));
  await page.screenshot({path:`tmp/verification/screenshots/${id}-level4.png`});
  await page.locator('#closeFormationDetail').click();
 }
 const frames=await page.evaluate(async()=>{
  const ids=['HFA_78_3_SUPPLY'];
  await SpriteRenderer.ensureModels(ids.map(id=>id+'__default'));
  const canvas=document.createElement('canvas');canvas.id='hfa-verification';canvas.width=1500;canvas.height=700;canvas.style='position:fixed;inset:0;z-index:999999;background:#17212b;width:1500px;height:700px';document.body.append(canvas);
  const ctx=canvas.getContext('2d');
  return ids.map((id,i)=>{
   const model=UnitModels[id+'__default'];
   for(const [j,angle] of [90,270].entries()){
    const w=model.weapons[0],clip=w.clip||model.presentation.idle;
    SpriteRenderer.draw(ctx,id+'__default',150+i*300,150+j*330,1,angle,clip,.4,w.id,false,true,false,{},angle,true,false,'ground',w.id,w.displayIndex);
    ctx.fillStyle='white';ctx.font='16px sans-serif';ctx.fillText(id+' / '+angle,70+i*300,280+j*330);
   }
   return {id,ready:SpriteRenderer.modelsReady([id+'__default']),weapons:model.weapons.map(w=>({id:w.id,sound:!!w.sound,events:w.attack.strikes.length}))};
  });
 });
 await page.locator('#hfa-verification').screenshot({path:'tmp/verification/screenshots/hfa7-directions.png'});
 expect(frames.every(f=>f.ready&&f.weapons.every(w=>w.events>0&&w.sound))).toBe(true);
 const beam=await page.evaluate(async()=>{
  game=Rules.create(false,1,[[{unitId:'HFA_78_3_SUPPLY',kitId:'default'}],[{unitId:'RGM_79',kitId:'machine_gun'}]],false,{costLimit:99999,unitCostLimit:99999,fogMode:'disabled'});
  game.tiles.forEach(r=>r.fill('plain'));game.deployment=null;const [u,v]=game.units;Object.assign(u,{x:3,y:5});Object.assign(v,{x:8,y:5});
  await SpriteRenderer.ensureAssets(SpriteRenderer.battleKeys({game}));
  const event=Rules.useSkill(game,u,'Irradiation',9,5),skill=Rules.unitSkills(u).find(s=>s.id==='Irradiation');
  const canvas=document.createElement('canvas');canvas.id='hfa7-beam';canvas.width=1200;canvas.height=400;canvas.style='position:fixed;inset:0;z-index:999999;background:#17212b;width:1200px;height:400px';document.body.append(canvas);
  const ctx=canvas.getContext('2d'),draws=[],original=ctx.drawImage.bind(ctx);
  ctx.drawImage=(...args)=>{draws.push(Object.keys(SpriteRenderer.images).find(k=>SpriteRenderer.images[k]===args[0]));original(...args);};
  SpriteEffects.setFogClip(new Path2D(),ctx);IrradiationFX.reset();IrradiationFX.start({...event,id:'hfa7-beam-proof'});
  const position=(x,y)=>({x:x*40,y:y*40});IrradiationFX.draw(ctx,1000,position,40);draws.length=0;
  IrradiationFX.draw(ctx,1000+(skill.chargeSeconds+.4)*1000,position,40);
  return {prefix:event.effectPrefix,parts:draws.filter(k=>k?.includes('GBO2_Irradiation')),visible:ctx.getImageData(0,0,1200,400).data.some((n,i)=>i%4===3&&n>0)};
 });
 expect(beam.prefix).toBe('GBO2_Irradiation');expect(beam.parts).toHaveLength(3);expect(beam.visible).toBe(true);
 await page.locator('#hfa7-beam').screenshot({path:'tmp/verification/screenshots/hfa7-beam.png'});
 expect(errors).toEqual([]);
});
