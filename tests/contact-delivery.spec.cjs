const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [1440,390])test('deliver full-progress task with missing old prerequisites '+width,async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width,height:1000});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Delivery PMC');await page.locator('#profileOnboardingConfirm').click();
 await page.evaluate(()=>{
  const state=Economy.snapshot(),task=ContactTasks.byId.get('efsf-11');
  state.contactIntro=true;state.contactTasks=[{id:task.id,status:'accepted',progress:1,progressVersion:task.progressVersion}];
  localStorage.setItem('projectgreed.economy.v1',SaveCodec.stringify(state));
 });
 await page.reload();await page.waitForFunction(()=>assetsReady);await page.evaluate(()=>I18n.setLanguage('zh'));
 const before=await page.evaluate(()=>Economy.snapshot().money);
 await page.locator('#shellMissions').click();
 await page.locator('#contactTasks [data-task-id="efsf-11"]').click();
 await expect(page.locator('#contactTasks')).toContainText('1/1');
 await expect(page.locator('#acceptedContactTaskAction')).toBeEnabled();
 await page.locator('#acceptedContactTaskAction').click();
 for(let i=0;i<12;i++){
  if(await page.evaluate(()=>Economy.snapshot().contactTasks[0].status==='claimed'))break;
  await page.locator('#liaisonDialogueNext').click();
 }
 expect(await page.evaluate(()=>Economy.snapshot().contactTasks[0].status)).toBe('claimed');
 expect(await page.evaluate(()=>Economy.snapshot().money)).toBe(before+20000);
 await page.reload();await page.waitForFunction(()=>assetsReady);
 expect(await page.evaluate(()=>Economy.snapshot().contactTasks[0].status)).toBe('claimed');expect(errors).toEqual([]);
});
