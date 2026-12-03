const {test,expect}=require('@playwright/test'),{pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [390,1440])test(`supply group cover, Final music and user audio at ${width}px`,async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width,height:960});
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('V178');await page.locator('#profileOnboardingConfirm').click();
 await page.evaluate(()=>{I18n.setLanguage('zh');Economy.creditActivity({id:'audio-wallet',matchId:'test',money:0,supplies:0,itemInventory:{'0079t1-token':20,'cargo-red':1,'cargo-white-ce71':2}});MenuShell.go('contactSupply');});
 const cover=page.locator('.supply-group-preview');await expect(cover).toBeVisible();await expect(cover.locator('canvas')).toHaveCount(1);
 await page.waitForFunction(()=>[...document.querySelectorAll('.supply-group-preview canvas')].every(c=>c.dataset.spriteReady==='true'));
 const layout=await cover.locator('canvas').evaluate(c=>JSON.parse(c.dataset.layout));
 expect(layout).toHaveLength(18);expect(new Set(layout.filter(e=>!e.ship).map(e=>e.scale)).size).toBe(1);
 expect(layout.find(e=>!e.ship).scale).toBe(layout.find(e=>e.ship).scale*2);
 expect(new Set(layout.filter(e=>!e.ship).map(e=>e.angle)).size).toBeGreaterThan(1);
 expect(Math.min(...layout.filter(e=>e.ship).map(e=>e.y))).toBeGreaterThan(Math.min(...layout.filter(e=>!e.ship).map(e=>e.y)));
 expect(await page.locator('#contactSupply').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 await page.screenshot({path:`tmp/verification/screenshots/v178-supply-${width}.png`});
 const finalMusic=await page.evaluate(async()=>{
  const saved=Net.snapshot,view=pageView;pageView='game';Net.snapshot={settings:{mode:'sweep'},game:{winner:null},contract:{objectives:[{status:'completed'}]}};MusicPlayer.sync();
  const scene=ART.music.tracks[MusicPlayer.index].scene,index=MusicPlayer.index;MusicPlayer.sync();const stable=index===MusicPlayer.index;
  await MusicPlayer.audio.play();const playing=!MusicPlayer.audio.paused;
  Net.snapshot=saved;pageView=view;MusicPlayer.sync();return {scene,stable,playing,returned:ART.music.tracks[MusicPlayer.index].scene};
 });expect(finalMusic).toEqual({scene:'final',stable:true,playing:true,returned:'menu'});
 if(width===390){
  const music=await page.evaluate(async()=>{
   const result=[];
   for(const track of ART.music.tracks){
    const audio=new Audio();audio.preload='metadata';
    const duration=await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('Music metadata timeout: '+track.name)),10000);
     audio.onloadedmetadata=()=>{clearTimeout(timer);resolve(audio.duration);};
     audio.onerror=()=>{clearTimeout(timer);reject(Error('Music decode failed: '+track.name));};
     audio.src=track.source;
    });
    result.push({name:track.name,duration});audio.removeAttribute('src');audio.load();
   }
   return result;
  });expect(music).toHaveLength(24);for(const track of music)expect(track.duration).toBeGreaterThan(0);
 }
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
