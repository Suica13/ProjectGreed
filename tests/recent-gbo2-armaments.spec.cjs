const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const ids=require('../docs/imports/reports/recent-gbo2-armaments.json').filter(r=>r.status==='replaced').map(r=>r.id);
test('GBO2 replacement models animate idle and render every ranged projectile and native muzzle flash',async({page})=>{
 test.setTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('public/client.html')).href);await page.waitForFunction(()=>assetsReady);
 await page.locator('#profileCompanyName').fill('Duel verification');await page.locator('#profileOnboardingConfirm').click();
 const result=await page.evaluate(async ids=>{
  await SpriteRenderer.ensureModels(ids.map(id=>id+'__default'));
  await SpriteRenderer.ensureAssets(ids.flatMap(id=>UnitModels[id+'__default'].weapons.flatMap(w=>[w.projectile?.asset,...(w.projectile?.sequence?.segments||[]).map(s=>s.asset),...(w.muzzleEffects||[]).map(e=>ART.effects[e]?.asset)])));
  const canvas=document.createElement('canvas');canvas.width=500;canvas.height=250;const ctx=canvas.getContext('2d');
  const translate=ctx.translate.bind(ctx);ctx.translate=(x,y)=>{if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Non-finite projectile position');translate(x,y);};
  const visible=()=>ctx.getImageData(0,0,500,250).data.some((v,i)=>i%4===3&&v>0);
  const results=[];
  for(const id of ids){const model=id+'__default',m=UnitModels[model];
   const drawIdle=t=>{ctx.clearRect(0,0,500,250);SpriteRenderer.draw(ctx,model,100,120,2,90,m.presentation.idle,t,null,false,true,false,{},90,true,false,'ground');return Array.from(ctx.getImageData(0,0,250,250).data);};
   const a=drawIdle(0),b=drawIdle(1.7);const animated=a.some((v,i)=>v!==b[i]);
   const weapons=[];
   for(const w of m.weapons.filter(w=>w.projectile)){
    const source={unit:{id:'a',model,brokenParts:{}},x:100,y:120,angle:90,scale:2},target={unit:{id:'b',model},x:400,y:120,angle:270,scale:2};
    const event={id:'verify',hit:true,empty:false},plan=WeaponEffects.plan(w,source,target,event),shot=plan.shots[0];
    ctx.clearRect(0,0,500,250);WeaponEffects.draw(ctx,{...w,muzzleEffects:[]},plan,shot.at+shot.flight*.5,source,event);
    const bullet=ctx.getImageData(150,20,300,210).data.some((v,i)=>i%4===3&&v>0);ctx.clearRect(0,0,500,250);
    WeaponEffects.draw(ctx,{...w,projectile:null},plan,shot.at+.02,source,event);
    weapons.push({id:w.id,bullet,flash:visible(),needsFlash:!!w.muzzleEffects?.length,shots:plan.shots.length,origin:shot.origin});
   }
   results.push({id,animated,weapons});
  }
  return results;
 },ids);
 for(const row of result){expect(row.animated,row.id+' idle').toBe(true);for(const w of row.weapons){expect(w.shots).toBeGreaterThan(0);expect(w.bullet,row.id+'/'+w.id+' projectile').toBe(true);if(w.needsFlash)expect(w.flash,row.id+'/'+w.id+' flash').toBe(true);}}
 for(let group=0;group<2;group++){
  await page.evaluate(({ids,group})=>{
   document.querySelector('#duel-proof')?.remove();const c=document.createElement('canvas');c.id='duel-proof';c.width=1500;c.height=750;c.style='position:fixed;inset:0;z-index:999999;background:#18232e';document.body.append(c);const ctx=c.getContext('2d');
   ids.slice(group*5,group*5+5).forEach((id,i)=>{const model=id+'__default',m=UnitModels[model],w=m.weapons.find(w=>w.projectile),pose=WeaponSequence.pose(w,w.attack.shots[0]+.03);
    for(const[j,angle]of [90,270].entries())SpriteRenderer.draw(ctx,model,130+i*300,150+j*350,2.6,angle,pose.clip||m.presentation.idle,pose.time,w.id,false,true,false,{},angle,true,false,'ground',w.id,pose.weaponDisplayIndex);
    ctx.fillStyle='white';ctx.font='14px sans-serif';ctx.fillText(id,15+i*300,330);
   });
  },{ids,group});
  await page.screenshot({path:`tmp/verification/screenshots/gbo2-armaments-${group}.png`});
 }
 expect(errors).toEqual([]);
});
