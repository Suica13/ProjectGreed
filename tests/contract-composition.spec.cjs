const {test,expect}=require('@playwright/test');
const {createServer}=require('../server');
const G=require('../shared/rules');
for(const width of [1440,390])test(`V158 contract composition and N10 deployment at ${width}px`,async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width,height:960});
 const app=createServer({port:0,aiDelayMs:999999,resultReturnMs:999999}),address=await app.listen(),base='http://127.0.0.1:'+address.port;
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const idle=()=>page.waitForFunction(()=>Net.snapshot&&!Net.awaiting);
 try{
  await page.goto(base);await page.waitForFunction(()=>assetsReady);
  await page.locator('#profileCompanyName').fill('N6 PMC');await page.locator('#profileOnboardingConfirm').click();
  await page.evaluate(()=>{
   I18n.setLanguage('zh');Economy.creditActivity({id:'n6-carrier',matchId:'n6-carrier',money:0,supplies:0,inventory:{Medea:1}});
   Economy.receiveDeliveries();
   const item=Economy.snapshot().storage.ships.find(item=>item.unitId==='Medea');
   localStorage.setItem('slg-formations-v1.PMC',JSON.stringify({version:3,squads:[{name:'N6',units:[{unitId:item.unitId,kitId:item.kitId,stockId:item.id}]}]}));
   localStorage.setItem('slg-formations-v1.PMC-active','0');
  });
  await page.reload();await page.waitForFunction(()=>assetsReady);
  await page.evaluate(base=>Lobby.reconnect(base),base);
  await page.locator('#createRoom').click();await page.locator('#roomCode').fill('CONTRACT_SIX');
  await page.locator('#newRoomMode').selectOption('sweep');await page.locator('#roomCreateForm button[type="submit"]').click();await idle();
  if(width<700)await page.locator('[data-room-tab="settings"]').click();
  expect(await page.locator('#sweepDifficulty option').evaluateAll(nodes=>nodes.map(node=>({value:node.value,disabled:node.disabled}))))
   .toEqual([1,2,3,4,5,6,7,8,9,10].map(n=>({value:String(n),disabled:false})));
  expect(await page.locator('#sweepEra option').evaluateAll(nodes=>nodes.filter(n=>!n.disabled).map(n=>n.value))).toEqual(['UC_0079_T1','UC_0087_T1','CE_0071_T1']);
  for(const [n,cost] of [[1,3000],[2,4500],[3,6000],[4,9000],[5,12000],[6,15000],[7,18000],[8,21000],[9,24000],[10,27000]]){
   await page.locator('#sweepDifficulty').selectOption(String(n));await idle();
   await expect.poll(()=>page.evaluate(()=>Net.snapshot.settings.sweepDifficulty)).toBe(n);
   await expect(page.locator('#roomCostLimit')).toHaveValue(String(cost));
   await expect(page.locator('#roomUnitLimit')).toHaveValue('5');
  }
  await page.locator('#sweepFaction').selectOption('ZEON|EFSF');await idle();
  await expect(page.locator('#roomCostLimit')).toHaveValue('27000');
  if(width<700)await page.locator('#closeRoomSettingsSheet').click();
  await page.locator('#startRoomGame').click();await expect(page.locator('#confirmFinalFormation')).toBeVisible();
  await page.locator('#confirmFinalFormation').click();
  await expect.poll(()=>page.evaluate(()=>Net.snapshot.phase)).toBe('deployment');
  const room=app.rooms.get('CONTRACT_SIX'),units=room.game.units.filter(u=>u.team>0&&!u.facility&&!G.modelOf(u).facility);
  expect(units).toHaveLength(56);expect(room.game.contract.objectives).toHaveLength(8);
  const weights=await page.evaluate(()=>['ground','space'].map(environment=>{
    const source=ContractForces.selectionFormations({sweepEra:'UC_0079_T1',sweepFaction:'ZEON',sweepEnvironment:environment,sweepDifficulty:10},Rules);
    return ['MS_06FZ','MS_09R2','MS_14F','MS_15F'].map(id=>source.filter(f=>f.units[0]===id).reduce((n,f)=>n+f.weight,0));
  }));
  for(const values of weights)for(const value of values)expect(value).toBeCloseTo(.24,8);
  for(const u of units){expect(G.modelOf(u).tags).toContain('UC_0079_T2');expect(u.hp).toBe(G.modelOf(u).hp);}
  expect(errors).toEqual([]);
 }finally{await app.close();}
});
