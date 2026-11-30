const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
for(const width of [1440,390])test(`pixel containers and supply transports at ${width}px`,async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width,height:900});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>assetsReady);
 for(const [grade,roll,transport] of [['A',0,'Medea'],['A',.9,'FatUncle'],['S',0,'PegasusClass'],['S',.9,'ZanzibarClass']]){
  await page.evaluate(({grade,roll})=>{
   const original=Math.random;Math.random=()=>roll;
   try{void SupplyDelivery.open([{grade,kind:'money',quantity:1}],()=>document.createElement('div'));}finally{Math.random=original;}
  },{grade,roll});
  await expect(page.locator('.supply-aircraft')).toHaveAttribute('data-transport',transport);
  await expect(page.locator('.supply-aircraft span')).toHaveCount(0);
  await expect(page.locator('.supply-aircraft canvas')).toHaveAttribute('data-sprite-ready','true');
  await expect(page.locator('.supply-delivery')).toHaveAttribute('data-phase','landed');
  await expect(page.locator('.supply-crate')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  expect(await page.evaluate(()=>{
   const rig=document.querySelector('.supply-parachute').getBoundingClientRect(),box=document.querySelector('.supply-crate').getBoundingClientRect();
   return Math.abs((rig.left+rig.right-box.left-box.right)/2)<1&&Math.abs(rig.bottom-box.top-12)<1;
  })).toBe(true);
  if(grade==='S'&&roll===.9){
   await page.evaluate(()=>{
    document.querySelector('.supply-delivery').dataset.phase='dropping';
    document.querySelector('.supply-crate').style.animation='none';
    document.querySelector('.supply-crate').style.opacity='1';
   });
   await page.locator('.supply-delivery-stage').screenshot({path:`tmp/verification/screenshots/container-parachute-${width}.png`});
  }
  await page.evaluate(()=>document.querySelector('.supply-delivery').close());
 }
 expect(errors).toEqual([]);
});
