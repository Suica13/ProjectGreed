// Compose existing ProjectWar pixels at native resolution for the portable map layer.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('@playwright/test');
(async()=>{
 const source=path.resolve(process.argv[2]),output=path.resolve(process.argv[3]);
 const map=JSON.parse(fs.readFileSync(path.join(source,'map.json'),'utf8'));
 const files=[...new Set([...map.terrainChunks,...map.sprites].map(s=>s.file))];
 const assets=Object.fromEntries(files.map(file=>[file,'data:image/'+(file.endsWith('.webp')?'webp':'png')+';base64,'+fs.readFileSync(path.join(source,path.basename(file))).toString('base64')]));
 const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':'chromium',headless:true});
 try{
 const page=await browser.newPage();
 const png=await page.evaluate(async({map,assets})=>{
  const images=Object.fromEntries(await Promise.all(Object.entries(assets).map(async([k,v])=>{const im=new Image();im.src=v;await im.decode();return [k,im];})));
  const canvas=document.createElement('canvas');canvas.width=map.width/2;canvas.height=map.height/2;
  const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
  for(const c of map.terrainChunks)ctx.drawImage(images[c.file],c.padding,c.padding,c.width/2,c.height/2,c.x/2,c.y/2,c.width/2,c.height/2);
  for(const s of [...map.sprites].sort((a,b)=>(a.order||0)-(b.order||0))){ctx.save();ctx.translate(s.x/2,s.y/2);ctx.rotate(s.angle);ctx.drawImage(images[s.file],-s.width/4,-s.height/4,s.width/2,s.height/2);ctx.restore();}
  return canvas.toDataURL('image/png').split(',')[1];
 },{map,assets});
 fs.writeFileSync(output,Buffer.from(png,'base64'));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
