const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
test('leave confirmation exits a room after WebGL map initialization',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);
 await page.waitForFunction(()=>typeof assetsReady!=='undefined'&&assetsReady);
 const result=await page.evaluate(()=>{
  const canvas=byId('map');SceneGraphics.begin(canvas);SceneGraphics.end(canvas);
  const webgl=canvas.getContext('2d')===null;
  setPageView('room');requestMenu();byId('confirmLeave').click();
  return {webgl,page:pageView,dialog:byId('leaveConfirm').open};
 });
 expect(result).toEqual({webgl:true,page:'menu',dialog:false});expect(errors).toEqual([]);
});
