const {test,expect}=require('@playwright/test'),path=require('node:path'),{pathToFileURL}=require('node:url');
for(const width of [1440,390])test(`updated liaison tasks, rewards and planning imports at ${width}px`,async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width,height:960});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(pathToFileURL(path.resolve('admin/task-tree-editor.html')).href);
 for(const [file,count,name]of [['zeon-吉翁联络人-1.1.json',26,'古董失物'],['efsf-联邦联络人-1.4.json',30,'天神射手']]){
  await page.locator('#file').setInputFiles('docs/data/contacts/'+file);await expect(page.locator('.node')).toHaveCount(count);
  expect(await page.evaluate(name=>TaskTreeEditor.snapshot().contacts[0].tasks.find(t=>t.name===name)?.text,name)).toContain('逻辑与奖励配置');
 }
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Contact Update');await page.locator('#profileOnboardingConfirm').click();
 await page.evaluate(()=>{Economy.meetLiaison('efsf');Economy.meetLiaison('zeon');});
 await page.locator('#shellMissions').click();await page.locator('#shellContactMerchants').click();
 await page.locator('[data-merchant-id="efsf"] .merchant-portrait').click();const terminal=page.locator('#merchantTerminal');
 await terminal.getByRole('button',{name:'任务',exact:true}).click();await terminal.locator('[data-task-id="efsf-30"]').click();
 await expect(terminal).toContainText('N7以上');await expect(terminal).toContainText('0079T2');await expect(terminal).toContainText('0/60');await expect(terminal).toContainText('LV6');
 for(const [language,title,phrase]of [['en','Divine Marksman','what separates an expert from an amateur'],['ja','天神の射手','専門家と素人の違い']]){
  await page.evaluate(language=>I18n.setLanguage(language),language);
  await expect(terminal).toContainText(title);await expect(terminal.locator('.contact-task-description')).toContainText(phrase);
  const expected=await page.evaluate(()=>I18n.text(ContactTasks.byId.get('efsf-30').description));
  await expect(terminal.locator('.contact-task-description')).toHaveText(expected);
 }
 await page.evaluate(()=>I18n.setLanguage('zh'));
 await expect(terminal.locator('.contact-task-description')).toContainText('以正确的方式达成目标的能力');
 await page.locator('#contactTaskAction').click();
 const before=await page.evaluate(()=>{const s=Economy.snapshot();Economy.creditAward({id:'sniper-browser',matchId:'sniper-browser',money:0,supplies:0,contactProgress:[{id:'efsf-30',amount:60}]});return {money:s.money,supplies:s.supplies};});
 await terminal.locator('[data-task-id="efsf-30"]').click();await page.locator('#contactTaskAction').click();await page.locator('#liaisonDialogueNext').click();
 await expect.poll(()=>page.evaluate(()=>Economy.snapshot().contactTasks.find(t=>t.id==='efsf-30').status)).toBe('claimed');
 const after=await page.evaluate(()=>{const s=Economy.snapshot();return {money:s.money,supplies:s.supplies,units:s.storage.deliveries.filter(u=>u.unitId==='RGM_79SP2').map(u=>u.unitGrowth.level)};});
 expect(after).toEqual({money:before.money+34000,supplies:before.supplies+1500,units:[6,6,6]});
 await terminal.getByRole('button',{name:'关闭',exact:true}).click();await page.locator('[data-merchant-id="zeon"] .merchant-portrait').click();await terminal.getByRole('button',{name:'任务',exact:true}).click();
 for(const [id,expected]of [['zeon-13','0/40'],['zeon-16','0/50'],['zeon-18','接取后解锁关卡'],['zeon-21','0/2'],['zeon-26','古代北宋的壶']]){await terminal.locator(`[data-task-id="${id}"]`).click();await expect(terminal).toContainText(expected);}
 await page.screenshot({path:`tmp/verification/screenshots/contact-update-${width}.png`});await page.reload();await page.waitForFunction(()=>assetsReady);
 expect(await page.evaluate(()=>Economy.snapshot().storage.deliveries.filter(u=>u.unitId==='RGM_79SP2').map(u=>u.unitGrowth.level))).toEqual([6,6,6]);expect(errors).toEqual([]);
});
