const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const {createServer}=require('../server');
for(const width of [1440,390])test(`full warehouse and 220 pilots connect, show mission COST and deploy at ${width}px`,async({page})=>{
 test.setTimeout(120000);page.setDefaultTimeout(15000);const app=createServer({host:'127.0.0.1',port:0}),address=await app.listen();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.setViewportSize({width,height:950});await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Large Profile');await page.locator('#profileOnboardingConfirm').click();
 const sizes=await page.evaluate(()=>{
  const value=ProfileSave.exportData();value.economy.baseFacilities={version:2,levels:{hq:5,factory:5,giantFactory:5,beacon:3,academy:5}};
  value.economy.inventory={RGM_79:110,Medea:44};value.economy.storage=Warehouse.empty();value.economy=Economy.validate(value.economy);
  value.economy.contactTasks=[{id:'efsf-13',status:'accepted'}];
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(128,128);
  let seed=123;for(let i=0;i<pixels.data.length;i+=4){for(let j=0;j<3;j++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;pixels.data[i+j]=seed>>>24;}pixels.data[i+3]=255;}ctx.putImageData(pixels,0,0);
  let avatar;for(const q of [.8,.65,.5]){avatar=canvas.toDataURL('image/jpeg',q);if(avatar.length<=PilotSystem.maxPortraitLength)break;}
  value.pilots.PMC.pilots=Array.from({length:220},(_,i)=>({...PilotSystem.createCustom('custom-large-'+i,'Pilot '+i),inDormStorage:i>=110,uploadedPortrait:avatar}));
  const ship=value.economy.storage.ships[0];ship.pilotId='custom-large-0';
  value.formations.PMC={version:3,index:0,squads:[{name:'Fleet',units:[{unitId:ship.unitId,kitId:ship.kitId,stockId:ship.id,customPilot:value.pilots.PMC.pilots[0]}]}]};
  const encoded=ProfileSave.encodeData(value);ProfileSave.importData(encoded);
  return {schema:encoded.schemaVersion,raw:JSON.stringify(value.economy).length,packed:JSON.stringify(encoded.economy).length};
 });
 expect(sizes.schema).toBe(4);expect(sizes.packed).toBeLessThan(sizes.raw*.6);
 await page.reload();await page.waitForFunction(()=>assetsReady);
 expect(await page.evaluate(()=>Economy.storedUnits().length)).toBe(154);
 await expect.poll(()=>page.evaluate(()=>Math.max(...JSON.parse(localStorage.getItem('projectgreed.custom-pilots.v3.shared')).pilots.map(p=>p.uploadedPortrait.length)))).toBeLessThanOrEqual(4096);
 expect(await page.evaluate(()=>Object.values(Formation.exportPilotStores()).flatMap(s=>s.pilots).length)).toBe(220);
 await page.evaluate(port=>{I18n.setLanguage('zh');Net.serverURL=`ws://127.0.0.1:${port}/ws`;Net.room='LARGEUI';byId('newRoomMode').value='sweep';Net.connect('create',true);},address.port);
 await expect.poll(()=>page.evaluate(()=>Net.snapshot?.settings.mode)).toBe('sweep');
 async function act(action,fields={}){await expect.poll(()=>page.evaluate(()=>!!Net.awaiting)).toBe(false);await page.evaluate(({action,fields})=>Net.request(action,fields),{action,fields});await expect.poll(()=>page.evaluate(()=>!!Net.awaiting)).toBe(false);}
 const settings=await page.evaluate(()=>Net.snapshot.settings);
 await act('configure_room',{...settings,battleMode:'mission',mapId:'mission_efsf_13',costLimit:9000});
 await expect.poll(()=>page.evaluate(()=>Net.snapshot.settings.mode)).toBe('mission');
 await page.locator('#roomFormation').click();await expect(page.locator('#formationBudget')).toContainText('COST');
 expect(await page.locator('#formationBudget').textContent()).not.toContain('NaN');
 await page.screenshot({path:`tmp/verification/screenshots/large-profile-cost-${width}.png`});
 const formation=await page.evaluate(()=>{const ship=Economy.storedUnits().find(u=>u.unitId==='Medea');return [{unitId:ship.unitId,kitId:ship.kitId,stockId:ship.id}];});
 await act('start_game',{formation});await expect.poll(()=>page.evaluate(()=>Net.snapshot.phase)).toBe('assembly');
 await act('confirm_formation');await expect.poll(()=>page.evaluate(()=>Net.snapshot.phase)).toBe('deployment');
 expect(errors).toEqual([]);
 }finally{await page.evaluate(()=>Net.leave()).catch(()=>{});await app.close();}
});