/* Reference artwork stays intact; SVG adds a small lower-left variant label. */
const fs=require('node:fs'),path=require('node:path');
const ROOT=process.cwd(),units=path.join(ROOT,'assets/units');
const policy=require(path.join(ROOT,'shared/thunderbolt-import-policy.json'));
const badges={MS_06F_TB:'TB',RGM_79_TB:'TB',FA_78NT_1:'FA-NT',FA_78_1B:'B',MS_07B_VD:'VD',MS_09F_BR:'BR',MS_09R_TB:'TB',MS_14A_TB:'TB',MS_14G_VD:'VD',RAG_79_0096ver:'0096',RGC_80_TB:'TB',RGC_80_WD:'WD',RGM_79C_G__TB:'TB',RGM_79N_SilverHazeKai:'SH',RGM_79SP2_WD:'WD',RGM_79_G_SW:'SW',RGM_79_WD:'WD',RMS_179_SemiStriker:'SS',RX_77D_WD:'WD',RX_77_3D_SW:'SW',RX_77_G:'G',RX_78GP01_Aqua:'AQUA',RX_78HMT:'HMT',RX_78XX_CortesCustom:'CC',RX_78XX_SW:'SW',RX_79_GS__TB:'TB',RX_79_G_SW:'SW',WorkLoader:'WL'};
const read=id=>JSON.parse(fs.readFileSync(path.join(units,id,'unit.json'),'utf8'));
const write=(id,p)=>fs.writeFileSync(path.join(units,id,'unit.json'),JSON.stringify(p,null,2)+'\n');
const report=[];
for(const id of ['FA_78_1_TB','FA_78_1_TB_WeaponModeB']){
 const p=read(id);if(p.materials.icon!=='MS.png')continue;
 const icon='FA_78_1_TB.png';if(!fs.existsSync(path.join(units,id,'textures',icon)))throw Error('Missing existing icon '+id);
 p.materials.icon=icon;p.materials.textures[icon]='textures/'+icon;write(id,p);report.push({id,status:'restored-existing',icon});
}
for(const [id,badge]of Object.entries(badges)){
 const p=read(id),icon='ReferenceIcon.svg';
 if(!['MS.png','TB_RenderedIcon.png',icon].includes(p.materials.icon)){report.push({id,status:'preserved-existing',icon:p.materials.icon});continue;}
 const reference=id==='RX_78GP01_Aqua'?'RX_78GP01':policy.units[id].stats,base=read(reference);
 const ref=base.materials.textures[base.materials.icon],source=path.join(units,reference,ref);
 if(base.materials.icon==='MS.png')throw Error('Placeholder reference '+reference);
 const mime=source.endsWith('.svg')?'image/svg+xml':'image/png',width=Math.max(27,badge.length*13+10);
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><image width="128" height="128" preserveAspectRatio="xMidYMid meet" href="data:${mime};base64,${fs.readFileSync(source).toString('base64')}"/><rect x="1" y="102" width="${width}" height="25" rx="3" fill="#10212d" fill-opacity=".94" stroke="#9fbed0" stroke-width="1"/><text x="${1+width/2}" y="121" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="#fff">${badge}</text></svg>\n`;
 fs.writeFileSync(path.join(units,id,'textures',icon),svg);
 p.materials.icon=icon;p.materials.textures[icon]='textures/'+icon;
 p.iconReference={unitId:reference,icon:base.materials.icon,badge,placement:'bottom-left'};write(id,p);
 report.push({id,status:'generated',reference,badge,icon});
}
fs.writeFileSync(path.join(ROOT,'docs/imports/reports/recent-unit-icons.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{})));
