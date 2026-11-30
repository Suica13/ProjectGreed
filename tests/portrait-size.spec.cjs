const {test,expect}=require('@playwright/test'),{pathToFileURL}=require('node:url'),path=require('node:path');
test('uploaded portraits retain 128 square pixels and persist below 4 KiB',async({page})=>{
 test.setTimeout(90000);page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Portrait Test');await page.locator('#profileOnboardingConfirm').click();
 const png=await page.evaluate(()=>{
  localStorage.setItem('projectgreed.custom-pilots.v3.shared',JSON.stringify({pilots:[PilotSystem.createCustom('custom-portrait-test','Portrait')],awards:[]}));
  const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d'),pixels=ctx.createImageData(512,256);let n=1;
  for(let i=0;i<pixels.data.length;i+=4){for(let j=0;j<3;j++){n=(Math.imul(n,1664525)+1013904223)>>>0;pixels.data[i+j]=n>>>24;}pixels.data[i+3]=255;}ctx.putImageData(pixels,0,0);return c.toDataURL('image/png').split(',')[1];
 });
 await page.reload();await page.waitForFunction(()=>assetsReady);await page.evaluate(()=>{I18n.setLanguage('zh');Formation.open();});
 await page.getByRole('button',{name:'宿舍',exact:true}).click();await page.locator('.dorm-card[data-pilot-id="custom-portrait-test"]').click();
 await page.locator('#changeCustomPilotPortrait').click();
 await page.locator('#uploadPilotPortrait').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await expect(page.locator('#customPilotPortraitPicker')).toBeHidden();
 const result=await page.evaluate(async()=>{
  const p=JSON.parse(localStorage.getItem('projectgreed.custom-pilots.v3.shared')).pilots[0],img=new Image();img.src=p.uploadedPortrait;await img.decode();
  return {length:p.uploadedPortrait.length,width:img.naturalWidth,height:img.naturalHeight,name:p.name,id:p.id};
 });
 expect(result.length).toBeLessThanOrEqual(4096);expect(result.width).toBe(128);expect(result.height).toBe(128);expect(result.id).toBe('custom-portrait-test');expect(result.name).toBe('Portrait');expect(errors).toEqual([]);
});