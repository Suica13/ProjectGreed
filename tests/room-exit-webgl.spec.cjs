const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
test('leave confirmation exits a room after WebGL map initialization',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>typeof assetsReady!=='undefined'&&assetsReady);
 const result=await page.evaluate(()=>{
  const canvas=byId('map');SceneGraphics.begin(canvas);SceneGraphics.end(canvas);
  const webgl=canvas.getContext('2d')===null;
  setPageView('game');drawMap(performance.now());requestMenu();byId('confirmLeave').click();
  return {webgl,page:pageView,dialog:byId('leaveConfirm').open};
 });
 expect(errors).toEqual([]);expect(result).toEqual({webgl:true,page:'menu',dialog:false});expect(errors).toEqual([]);
});

for (const width of [1440,390]) test('active offline contract exits to visible menu at '+width,async({page})=>{
 test.setTimeout(60000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width,height:950});
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Exit regression');
 await page.locator('#profileOnboarding input[value="EFSF"]').check();
 await page.locator('#profileOnboardingConfirm').click();
 await page.evaluate(()=>{
  const stock=Economy.storedUnits().find(s=>s.unitId==='MedeaKai');
  if(!stock)throw Error('Missing starter carrier');
  window.exitFormation=[{unitId:stock.unitId,kitId:stock.kitId,stockId:stock.id}];
  byId('offlineRoomMode').value='sweep';LocalRoom.open();
 });
 await page.waitForFunction(()=>Net.snapshot?.phase==='waiting');
 await page.evaluate(()=>Net.request('start_game',{formation:window.exitFormation}));
 await page.waitForFunction(()=>Net.snapshot?.phase==='assembly',null,{timeout:10000}).catch(async e=>{console.log(await page.evaluate(()=>({phase:Net.snapshot?.phase,stock:Economy.storedUnits(),text:document.body.innerText.slice(-3000)})));throw e;});
 await page.evaluate(()=>Net.request('confirm_formation',{formation:window.exitFormation}));
 await page.waitForFunction(()=>Net.snapshot?.phase==='deployment'&&!BattleAssets.loading,null,{timeout:15000}).catch(async e=>{console.log(await page.evaluate(()=>({phase:Net.snapshot?.phase,stock:Economy.storedUnits(),text:document.body.innerText.slice(-3000)})));throw e;});
 await page.evaluate(()=>Net.request('auto_place_deployment'));
 await page.waitForFunction(()=>!Net.awaiting);
 await page.evaluate(()=>Net.request('confirm_deployment'));
 await page.waitForFunction(()=>pageView==='game'&&Net.snapshot?.phase!=='deployment'&&!BattleAssets.loading);
 await page.evaluate(()=>drawMap(performance.now()));
 await page.locator('#netSettings').click();
 await expect(page.locator('#leaveConfirm')).toBeVisible();
 // Exit must not touch GPU drawing even if a context is unavailable.
 await page.evaluate(()=>{const begin=SceneGraphics.begin;SceneGraphics.begin=()=>{throw Error('exit attempted to draw');};try{byId('confirmLeave').click();}finally{SceneGraphics.begin=begin;}});
 await expect(page.locator('#start')).toBeVisible();
 await expect(page.locator('#gameScene')).toBeHidden();
 await expect(page.locator('#leaveConfirm')).toBeHidden();
 expect(await page.evaluate(()=>({view:pageView,active:Net.active,frame:animationFrameId}))).toEqual({view:'menu',active:false,frame:null});
 // Let queued transport and animation callbacks run before checking again.
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(page.locator('#start')).toBeVisible();
 expect(errors).toEqual([]);
});
