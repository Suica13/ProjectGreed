const {test,expect}=require('@playwright/test'),{pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [390,1440])test(`V176 supply group cover and user audio at ${width}px`,async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width,height:960});
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('V176');await page.locator('#profileOnboardingConfirm').click();
 await page.evaluate(()=>{I18n.setLanguage('zh');Economy.creditActivity({id:'audio-wallet',matchId:'test',money:0,supplies:0,itemInventory:{'0079t1-token':20,'cargo-red':1,'cargo-white-ce71':2}});MenuShell.go('contactSupply');});
 const cover=page.locator('.supply-group-preview');await expect(cover).toBeVisible();await expect(cover.locator('canvas')).toHaveCount(18);
 await page.waitForFunction(()=>[...document.querySelectorAll('.supply-group-preview canvas')].every(c=>c.dataset.spriteReady==='true'));
 expect(await cover.locator('canvas').evaluateAll(nodes=>nodes.every(c=>c.dataset.previewAngle==='180'&&c.dataset.shooting==='false'))).toBe(true);
 expect(await page.locator('#contactSupply').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 await page.screenshot({path:`tmp/verification/screenshots/v176-supply-${width}.png`});
 const decoded=await page.evaluate(async()=>{
  const ctx=new AudioContext(),keys=Object.keys(ART.presentation).filter(k=>ART.presentation[k]?.file?.includes('User_')),result=[];
  for(const key of keys){const s=ART.presentation[key],bytes=await(await fetch(ART.sounds[s.asset])).arrayBuffer(),b=await ctx.decodeAudioData(bytes);result.push({key,duration:b.duration,expected:s.duration});}
  await ctx.close();return result;
 });expect(decoded.length).toBe(12);for(const sound of decoded)expect(Math.abs(sound.duration-sound.expected)).toBeLessThan(.05);
 await page.evaluate(()=>{window.testSoundCues=[];const old=WeaponAudio.play;WeaponAudio.play=function(sound,...args){window.testSoundCues.push(sound?.asset);return old.call(this,sound,...args);};});
 await page.locator('#supplyDrawOnce').click();await expect(page.locator('#supplyOpenCrate')).toBeEnabled({timeout:20000});await page.locator('#supplyOpenCrate').click();await expect(page.locator('.supply-reward-panel')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>window.testSoundCues.some(k=>/supply(?:Rare)?RewardSound/.test(k)))).toBe(true);
 expect(await page.evaluate(()=>window.testSoundCues.includes('presentation/supplyDrawSound'))).toBe(true);
 await page.locator('.supply-reward-panel button').click();
 await page.evaluate(()=>{Economy.creditAward({id:'ready-sound',matchId:'test',kind:'result',money:0,supplies:0,achievementProgress:[{id:'pmc',amount:1}]});MenuShell.go('contactAchievements');});
 await expect.poll(()=>page.evaluate(()=>window.testSoundCues.includes('presentation/objectiveReadySound'))).toBe(true);
 await page.locator('[data-achievement="pmc"] button').click();await expect.poll(()=>page.evaluate(()=>window.testSoundCues.includes('presentation/claimRewardSound'))).toBe(true);
 expect(errors).toEqual([]);
});
