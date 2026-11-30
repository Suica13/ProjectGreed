const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
for(const [language,width]of [['en',1440],['ja',390]]) test(`recent liaison localization and company name in ${language}`,async({page})=>{
 test.setTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width,height:950});
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Alpha Company');
 await page.locator('#profileOnboarding input[value="EFSF"]').check();
 await page.locator('#profileOnboardingConfirm').click();
 await page.evaluate(()=>{
  const profile=ProfileSave.encodeData();
  profile.economy.contactTasks=[{id:'efsf-15',status:'claimed',progress:1}];
  ProfileSave.importData(profile);
 });
 await page.reload();await page.waitForFunction(()=>assetsReady);
 await page.evaluate(l=>{I18n.setLanguage(l);ContactUI.open('contactMerchants');},language);
 await page.locator('[data-merchant-id="anaheim"] .merchant-portrait').click();
 const dialogue=page.locator('#merchantTerminal .liaison-dialogue-text');
 await expect(dialogue).toContainText('Alpha Company');
 expect(await dialogue.innerText()).not.toContain('玩家公司名');
 if(language==='en')expect(await dialogue.innerText()).not.toMatch(/[\u3400-\u9fff]/);
 const result=await page.evaluate(()=>({wave:I18n.text('友军第4/5轮支援抵达，22个单位进入战区。'),name:ART.prefabs.find(p=>p.id==='GN_001').weapons.EF_BeamSaber_Double_DBDF.name}));
 expect(result.wave).toContain('4/5');expect(result.wave).toContain('22');expect(result.name).toContain('Lv.2');
 await page.screenshot({path:`tmp/verification/screenshots/V162-localization-${language}.png`});
 expect(errors).toEqual([]);
});
