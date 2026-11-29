const {test,expect}=require('@playwright/test'),{createServer}=require('../server'),G=require('../shared/rules');
test('browser receives a 216-unit delta stream and restores a full baseline on sync',async({page})=>{
 test.setTimeout(180000);page.setDefaultTimeout(15000);const app=createServer({host:'127.0.0.1',port:0}),address=await app.listen(),base='http://127.0.0.1:'+address.port,errors=[];page.on('pageerror',e=>errors.push(e.stack));
 try{
  await page.goto(base,{timeout:60000});await page.waitForFunction(()=>assetsReady,null,{timeout:60000});await page.locator('#profileCompanyName').fill('Large contract regression');await page.locator('#profileOnboardingConfirm').click();
  await page.evaluate(base=>{Net.serverURL=base.replace('http:','ws:')+'/ws';Net.room='LARGEWIRE';Net.connect('create',true);},base);
  await page.waitForFunction(()=>Net.snapshot&&!Net.awaiting);
  await page.evaluate(()=>{window.receivedWire=[];Net.socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(['state','state_delta'].includes(m.type))receivedWire.push({type:m.type,sequence:m.sequence||m.wireSequence});});});
  const room=app.rooms.get('LARGEWIRE'),entry={unitId:'Type61',kitId:'standard'};
  room.game=G.create(false,1,[[entry],[entry]],false,{fogMode:'disabled'});const template=room.game.units[0];room.game.tiles=Array.from({length:40},()=>Array(60).fill('plain'));
  room.game.units=Array.from({length:216},(_,i)=>({...structuredClone(template),id:'load-'+i,x:2+i%50,y:2+Math.floor(i/50)}));
  room.settings.mode='regular';room.settings.mapId=room.game.mapId;Object.assign(room,{started:true,matchId:'large-wire',phase:'idle',turnNotBefore:0});room.turnDone=room.turnDone.map((_,i)=>i!==0);
  await page.evaluate(()=>Net.request('sync'));await page.waitForFunction(()=>!Net.awaiting&&Net.snapshot.game.units.length===216);
  for(let i=0;i<12;i++){room.game.units[i].hp-=25;await page.evaluate(()=>Net.request('share_units'));await page.waitForFunction(()=>!Net.awaiting);}
  const revision=room.revision;await page.waitForFunction(r=>Net.revision>=r,revision);
  expect(await page.evaluate(()=>receivedWire.filter(m=>m.type==='state_delta').length)).toBeGreaterThan(8);
  expect(await page.evaluate(()=>Net.snapshot.game.units.slice(0,12).map(u=>u.hp))).toEqual(room.game.units.slice(0,12).map(u=>u.hp));
  await page.evaluate(()=>{receivedWire=[];Net.request('sync');});await page.waitForFunction(()=>!Net.awaiting&&receivedWire.some(m=>m.type==='state'));
  expect(await page.evaluate(()=>Net.snapshot.game.units.length)).toBe(216);expect(errors).toEqual([]);
 }finally{await page.close();await app.close();}
});

