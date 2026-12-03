const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules'),C=require('../tools/weapon-store.cjs'),A=require('../shared/catalog-adjustments.cjs');
const report=require('../docs/imports/reports/recent-gbo2-armaments.json'),replaced=report.filter(r=>r.status==='replaced');
const raw=id=>C.expandPrefab(require('../assets/units/'+id+'/unit.json'));
test('exact GBO2 armaments retain requested chassis and BU shared weapon priority',()=>{
 assert.equal(replaced.length,10);
 const policy=require('../shared/thunderbolt-import-policy.json');
 for(const {id} of replaced){const p=raw(id),base=raw(policy.units[id].stats),runtime=G.catalog.prefabs.find(x=>x.id===id);
  for(const k of ['hp','move','mobility','accuracy','cost'])assert.equal(p.stats[k],base.stats[k],id+'/'+k);
  assert(p.armamentSource.startsWith('GundamWars_BattleOperation2'));
  assert.equal(Object.keys(runtime.weapons).length,Object.keys(p.weapons).length,id+' phantom weapon');
  for(const w of Object.values(runtime.weapons)){assert.equal(w.armamentSource,'GBO2');assert(w.nativeTiming.projectiles>0);assert(!w.thunderboltDamageScale);assert(w.localization?.en?.name&&w.localization?.ja?.name,id+'/'+w.sourceName);}
 }
 const vd=G.catalog.prefabs.find(p=>p.id==='MS_14G_VD');assert.equal(vd.weapons.ZN_MS_14_BR.gbo2SharedRef,'ZN_MS_14_BR__lv1');
 assert.equal(vd.weapons.ZN_TwinBeamSword_AF.gbo2SharedRef,'ZN_TwinBeamSword_AF_A__lv2');
 assert(raw('MS_14G_VD').layers.find(l=>l.name==='ZN_TwinBeamSword_C').hidden);
 assert.equal(vd.name,'勇士［VD］');
 for(const row of report.filter(r=>r.status==='preserved-battle-universe'))assert(raw(row.id).source.startsWith('GW_BattleUniverse'));
});
test('retired weapon offsets remain archived without recreating removed weapons',()=>{
 const registry=A.read(),p=raw('FA_78_1_TB_WeaponModeB');
 assert(Object.keys(registry.units[p.id]).some(k=>k.includes('/Common_Cqb/')));A.unit(p,registry);
 assert(!p.weapons.Common_Cqb);assert(p.weapons.EF_FA_78_1_TB_AMS);
});
test('all imported firing chains can attack and damage a deployed enemy',()=>{
 for(const {id} of replaced){const g=G.create(false,32,[[{unitId:id,kitId:'default'}],[{unitId:'Type61',kitId:'standard'}]],false,{costLimit:99999,unitCostLimit:99999,fogMode:'disabled'});
  g.tiles.forEach(r=>r.fill('plain'));g.deployment=null;const[a,b]=g.units;Object.assign(a,{x:4,y:5,pilot:{stats:{shooting:200,melee:200,accuracy:200,reaction:200,defense:100,speed:100,leadership:100,awakening:100}}});Object.assign(b,{y:5,hp:1000000,shield:0});
  const m=G.modelOf(a);
  for(const w of m.weapons){Object.assign(a,{en:m.en,acted:false,brokenParts:{}});Object.assign(b,{x:a.x+Math.max(1,w.min),hp:1000000});
   assert(G.canAttack(g,a,b,w),id+'/'+w.id+' blocked');
   for(let i=0;i<20&&b.hp===1000000;i++)G.resolveProjectile(g,a,b,{...w,hitScale:1e6},'counter');
   assert(b.hp<1000000,id+'/'+w.id+' no damage');
  }
 }
});
