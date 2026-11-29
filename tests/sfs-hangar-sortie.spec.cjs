const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [1440,390])test('hangar automatic four-unit sortie and SFS rider portraits '+width,async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width,height:1000});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady,null,{timeout:60000});
 if(await page.locator('#profileOnboardingConfirm').isVisible()){await page.locator('#profileCompanyName').fill('SFS验证');await page.locator('#profileOnboardingConfirm').click();}
 await page.evaluate(async()=>{
  Net.leave();session++;const e={unitId:'RGM_79',kitId:'machine_gun'};game=Rules.create(false,7,[[e],[e]],false,{fogMode:'disabled'});game.tiles.forEach(r=>r.fill('plain'));game.deployment=null;
  const source=game.units[0],enemy=game.units[1];const carrier={...structuredClone(source),id:'ship',model:'ColumbusClass__standard',x:12,y:12};carrier.hp=Rules.modelOf(carrier).hp;carrier.en=Rules.modelOf(carrier).en;
  const h=Rules.hangars.of(carrier)[0];const cargo=Array.from({length:8},(_,i)=>({...structuredClone(source),id:'cargo-'+i,embarked:{carrierId:carrier.id,hangarId:h.id,boardRound:null}}));
  game.units=[carrier,...cargo,enemy];Rules.hangars.sync(game);phase='idle';pending=moving=battleView=null;selected=carrier.id;mode='select';squadSingleMove=false;
  await SpriteRenderer.ensureModels(game.units.map(u=>u.model));setPageView('game');update();HangarUI.open(carrier);
 });
 await page.locator('[data-auto-hangar-launch]').first().click();await expect(page.locator('#hangarDialog')).not.toBeVisible();
 const picked=await page.evaluate(()=>{const cell=[...HangarUI.cells()][0].split(',').map(Number);HangarUI.click({x:cell[0],y:cell[1]});return game.units.filter(u=>u.pendingMove?.launch).map(u=>u.id);});
 expect(picked).toEqual(['cargo-0','cargo-1','cargo-2','cargo-3']);
 await page.evaluate(async()=>{
  const source=getUnit('cargo-0'),enemy=game.units.find(u=>u.team===1);const carriers=Array.from({length:4},(_,i)=>{const u={...structuredClone(source),id:'sfs-'+i,model:'DodaiYS__standard',x:10,y:10,squadId:'fleet',squadSlot:i};delete u.embarked;delete u.pendingMove;u.hp=Rules.modelOf(u).hp;u.acted=false;return u;});
  const riders=carriers.map((c,i)=>{const u={...structuredClone(source),id:'rider-'+i,x:10,y:10,embarked:{carrierId:c.id,hangarId:Rules.hangars.of(c)[0].id,exposed:true,boardRound:null}};delete u.pendingMove;u.acted=false;return u;});
  game.units=[...carriers,...riders,enemy];Rules.hangars.sync(game);HangarUI.cancel();phase='idle';pending=moving=null;selected=carriers[0].id;mode='select';await SpriteRenderer.ensureModels(game.units.map(u=>u.model));update();
 });
 const strip=page.locator('.battle-squad-strip');await expect(strip).toContainText('4/4 · 8/8');await expect(strip.locator('[data-squad-member]')).toHaveCount(8);
 const boxes=await strip.locator('[data-squad-member]').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height];}));expect(new Set(boxes.map(b=>b.slice(0,2).join(','))).size).toBe(8);
 const bounds=await strip.boundingBox();for(const box of boxes){expect(box[1]).toBeGreaterThanOrEqual(bounds.y);expect(box[1]+box[3]).toBeLessThanOrEqual(bounds.y+bounds.height);}
 await strip.locator('[data-squad-member="rider-3"]').click();expect(await page.evaluate(()=>selected)).toBe('rider-3');expect(errors).toEqual([]);
 await page.screenshot({path:'tmp/verification/screenshots/sfs-hangar-'+width+'.png',fullPage:true});
});
