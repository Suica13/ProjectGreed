const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [1440,390])test(`map range inspection separates overlays at ${width}px`,async({page})=>{
 test.setTimeout(120000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width,height:950});
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Range Test');
 await page.locator('#profileOnboardingConfirm').click();
 await page.evaluate(async()=>{
  Net.leave();session++;
  const entry={unitId:'RGM_79',kitId:'machine_gun'},ship={unitId:'SalamisClassLateType',kitId:'standard'};
  game=Rules.create(false,12,[[entry,ship],[entry]],false,{mapId:Object.values(Rules.catalog.maps).find(m=>m.environment==='space'&&!m.mission&&!m.contract).id,fogMode:'disabled',costLimit:99999,unitCostLimit:99999});
  game.deployment=null;
  game.units.forEach((u,i)=>{Object.assign(u,{x:8+i*2,y:8,acted:false,moved:false});delete u.deploymentStaged;});
  await SpriteRenderer.ensureAssets(SpriteRenderer.battleKeys(game));
  phase='idle';pending=moving=battleView=null;mode='select';selected=game.units[0].id;
  setPageView('game');update();MapCamera.focus(10,8);MapCamera.setPercent(15);drawMap(performance.now());
 });
 const filter=page.locator('#mapRangeFilter');await expect(filter).toBeVisible();
 const bounds=await filter.boundingBox();expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(width);
 for(const value of ['move','attack','command','supply','none','all']){
  await filter.selectOption(value);
  expect(await page.evaluate(()=>['move','attack','command','supply'].filter(k=>MapCamera.rangeVisible(k)))).toEqual(value==='all'?['move','attack','command','supply']:value==='none'?[]:[value]);
 }
 const drawing=await page.evaluate(()=>{
  const unit=game.units.find(u=>Rules.modelOf(u).ship),calls=[];
  const ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){calls.push(this.strokeStyle);},fillRect(){calls.push('fill');},setLineDash(d){calls.push(d);}};
  UnitIdentity.drawCommandAura(ctx,unit,{x:100,y:100},16,unit);return calls;
 });
 expect(drawing).not.toContain('fill');expect(drawing).toContain('#f3ce68');expect(drawing).toContain('#51e5d3');expect(drawing).toContainEqual([]);
 await page.screenshot({path:`tmp/verification/screenshots/map-ranges-${width}.png`});
 await filter.selectOption('none');
 expect(await page.evaluate(()=>{mode='move';return MapCamera.rangeVisible('move');})).toBe(true);
 for(const actionMode of ['attack-target','attack-weapons']) expect(await page.evaluate(m=>{mode=m;return MapCamera.rangeVisible('attack');},actionMode)).toBe(true);
 const boxes=await page.evaluate(()=>{
  const state={objectives:[],containers:[{x:1,y:1,itemId:'visible'},{x:8,y:8,itemId:'hidden'}]};
  ContractUI.receive({started:false,contract:state,game:{units:[],winner:null,intel:{visibleCells:['1,1']}}});
  const original=ContainerTexture.get, draws=[];
  ContainerTexture.get=id=>id;
  const ctx={save(){},restore(){},drawImage(texture){draws.push(texture);}};
  try {
   ContractUI.drawCoverage(ctx,{ox:0,oy:0,tile:16});
   const normal=draws.splice(0);
   ContractUI.drawCoverage(ctx,{ox:0,oy:0,tile:16},{visibleCells:['8,8']});
   const playback=draws.splice(0);
   ContractUI.drawCoverage(ctx,{ox:0,oy:0,tile:16},{visibleCells:[]});
   return {normal,playback,hidden:draws};
  } finally {ContainerTexture.get=original;}
 });
 expect(boxes).toEqual({normal:['visible'],playback:['hidden'],hidden:[]});
 expect(errors).toEqual([]);
});