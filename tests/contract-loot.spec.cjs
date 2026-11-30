const {test,expect}=require('@playwright/test');
const {createServer}=require('../server');
const G=require('../shared/rules');
for(const width of [1440,390])test(`contract cargo recovery and warehouse UI at ${width}px`,async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width,height:960});
 const app=createServer({port:0,aiDelayMs:999999,resultReturnMs:999999}),address=await app.listen(),base='http://127.0.0.1:'+address.port;
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const idle=()=>page.waitForFunction(()=>Net.snapshot&&!Net.awaiting);
 try{
  await page.goto(base);await page.waitForFunction(()=>assetsReady);
  await page.locator('#profileCompanyName').fill('N6 PMC');await page.locator('#profileOnboardingConfirm').click();
  await page.evaluate(()=>{
   I18n.setLanguage('zh');Economy.creditActivity({id:'n6-carrier',matchId:'n6-carrier',money:0,supplies:0,inventory:{PegasusClass:1}});
   Economy.receiveDeliveries();
   const item=Economy.snapshot().storage.ships.find(item=>item.unitId==='PegasusClass');
   localStorage.setItem('slg-formations-v1.PMC',JSON.stringify({version:3,squads:[{name:'N6',units:[{unitId:item.unitId,kitId:item.kitId,stockId:item.id}]}]}));
   localStorage.setItem('slg-formations-v1.PMC-active','0');
  });
  await page.reload();await page.waitForFunction(()=>assetsReady);
  expect(await page.evaluate(async()=>{
    await ContainerTexture.ready;
    return ['cargo-white','cargo-yellow','cargo-red','cargo-green'].every(id=>{
      const canvas=ContainerTexture.get(id),ctx=canvas.getContext('2d');
      return canvas.width===256&&ctx.getImageData(0,0,1,1).data[3]===0&&ctx.getImageData(128,80,1,1).data[3]>200;
    });
  })).toBe(true);
  await page.evaluate(base=>Lobby.reconnect(base),base);
  await page.locator('#createRoom').click();await page.locator('#roomCode').fill('CONTRACT_SIX');
  await page.locator('#newRoomMode').selectOption('sweep');await page.locator('#roomCreateForm button[type="submit"]').click();await idle();
  if(width<700)await page.locator('[data-room-tab="settings"]').click();
  await page.locator('#sweepDifficulty').selectOption('6');await idle();
  await page.locator('#sweepFaction').selectOption('ZEON|EFSF');await idle();
  await expect(page.locator('#roomCostLimit')).toHaveValue('15000');
  if(width<700)await page.locator('#closeRoomSettingsSheet').click();
  await page.locator('#startRoomGame').click();await expect(page.locator('#confirmFinalFormation')).toBeVisible();
  await page.locator('#confirmFinalFormation').click();
  await expect.poll(()=>page.evaluate(()=>Net.snapshot.phase)).toBe('deployment');
  await expect(page.locator('#operationBriefing')).toBeVisible();
  await page.locator('#operationBriefing footer button').filter({hasText:'关闭'}).click();

  await page.evaluate(()=>Net.request('auto_place_deployment'));await idle();
  await page.evaluate(()=>Net.request('confirm_deployment'));await idle();
  const room=app.rooms.get('CONTRACT_SIX'),ship=room.game.units.find(u=>G.ownerOf(u)===0),cell=G.cells(ship)[0];
  room.game.contract.containers=[{id:'ui-white',itemId:'cargo-white',...cell},{id:'ui-red',itemId:'cargo-red',...cell}];
  await page.evaluate(()=>Net.request('wait',{unitId:game.units.find(u=>Rules.ownerOf(u)===0).id,single:true}));await idle();
  await page.evaluate(()=>{BriefingUI.close();selected=game.units.find(u=>Rules.ownerOf(u)===0).id;update();});
  await page.locator('#hudCollectCargo').click();await idle();
  expect(ship.cargoHold).toHaveLength(2);expect(room.game.contract.containers).toHaveLength(0);
  await page.locator('#hudCargoHold').click();await expect(page.locator('#cargoHoldDialog')).toBeVisible();
  await expect(page.locator('[data-discard-container]')).toHaveCount(2);
  await page.locator('[data-discard-container="ui-white"]').click();
  await page.getByRole('button',{name:'确认',exact:true}).click();await idle();
  expect(ship.cargoHold).toHaveLength(1);expect(ship.cargoHold[0].itemId).toBe('cargo-red');
  await expect(page.locator('[data-discard-container]')).toHaveCount(1);
  await expect(page.locator('[data-discard-container]')).toBeEnabled();
  await page.locator('#cargoHoldDialog button').filter({hasText:'关闭'}).click();
  const zone=room.game.contract.extraction;Object.assign(ship,{x:zone.x+2,y:zone.y+2});
  await page.evaluate(()=>Net.request('contract_extract',{unitId:selected}));
  await page.waitForFunction(()=>Net.snapshot.rewardsSettled);
  expect(await page.evaluate(()=>Economy.snapshot().itemInventory['cargo-red'])).toBe(1);
  expect(await page.evaluate(()=>Economy.snapshot().itemInventory['cargo-white']||0)).toBe(0);
  await page.evaluate(()=>{Net.leave();ItemStorageUI.open();document.querySelector('#warehouseItemsTab').click();});
  await expect(page.locator('[data-item-id="cargo-red"]')).toBeVisible();
  await page.locator('[data-item-id="cargo-red"]').click();
  await expect(page.locator('.item-storage-detail')).toContainText('开启功能暂未开放');
  await page.evaluate(()=>I18n.setLanguage('en'));
  await expect(page.locator('[data-item-id="cargo-red"]')).toHaveAttribute('aria-label',/Red Container/);
  await page.evaluate(()=>I18n.setLanguage('ja'));
  await expect(page.locator('[data-item-id="cargo-red"]')).toHaveAttribute('aria-label',/赤色コンテナ/);
  expect(errors).toEqual([]);
 }finally{await app.close();}
});
