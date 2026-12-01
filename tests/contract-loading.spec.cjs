const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
test('mobile contract map readiness excludes combat preload and settlement never waits for new art',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:390,height:844});
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 const session=await page.context().newCDPSession(page);await session.send('Emulation.setCPUThrottlingRate',{rate:4});
 const report=await page.evaluate(async()=>{
  const entry={unitId:'Medea',kitId:'standard'},g=Rules.create(false,31,[[entry],[entry]],false,{fogMode:'disabled'});
  const snapshot={room:'LOAD',matchId:'LOAD',started:true,phase:'deployment',game:g};
  BattleAssets.release();
  const full=SpriteRenderer.battleKeys(snapshot),map=SpriteRenderer.battleKeys(snapshot,{mapOnly:true});
  const start=performance.now();await new Promise(resolve=>{if(!BattleAssets.guard(snapshot,resolve))resolve();});
  const mapMs=performance.now()-start;
  const ready=SpriteRenderer.readyAssets(map);
  const original=SpriteRenderer.ensureAssets;let settlementLoads=0;
  SpriteRenderer.ensureAssets=(...args)=>{settlementLoads++;return original(...args);};
  const finishStart=performance.now();
  const blocked=BattleAssets.guard({...snapshot,phase:'finished',game:{...g,units:[{model:'MA_08__standard'}]}},()=>{throw Error('Late settlement resume');});
  const finishMs=performance.now()-finishStart;
  await new Promise(resolve=>setTimeout(resolve,150));SpriteRenderer.ensureAssets=original;
  return {fullAssets:full.length,mapAssets:map.length,mapMs,finishMs,ready,blocked,settlementLoads};
 });
 expect(report.ready).toBe(true);expect(report.mapAssets).toBeLessThan(report.fullAssets);
 expect(report.blocked).toBe(false);expect(report.settlementLoads).toBe(0);
 fs.mkdirSync('tmp/verification/reports',{recursive:true});fs.writeFileSync('tmp/verification/reports/contract-loading-mobile.json',JSON.stringify(report,null,2));console.log(report);
});
