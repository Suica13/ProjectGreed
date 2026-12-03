const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const G=require('../shared/rules'),Codec=require('../tools/weapon-store.cjs');
const availability=require('../docs/imports/reports/duel-additions-availability.json');
const production=require('../shared/production-data.cjs'),tree=require('../shared/development-tree.json');
const raw=id=>Codec.expandPrefab(require('../assets/units/'+id+'/unit.json'));
const targets=[...availability.map(r=>r.id),'FA_78_1_TB','FA_78_1_TB_WeaponModeB','FA_78_1_TB_NA','MS_06R_TB','MS_06R_TB_WeaponModeB','MS_06F_TB','RGM_79_TB'];
test('Eight additional Duel variants use requested base panels, era and no technology unlocks',()=>{
 assert.equal(availability.length,8);
 for(const row of availability){const p=raw(row.id),base=raw(row.reference);
  for(const key of ['hp','en','move','mobility','accuracy','cost','sensors'])assert.deepEqual(p.stats[key],row.id==='WorkLoader'&&key==='en'?1000:base.stats[key],row.id+'/'+key);
  assert.deepEqual(p.defenses,base.defenses,row.id);assert.deepEqual(p.attackBonuses,base.attackBonuses,row.id);
  assert(p.localization.en.name&&p.localization.ja.name,row.id);
  assert(production.licenseOffers[row.id].money>0,row.id);
  assert(!Object.values(tree).flat().some(n=>n.unlocks.includes(row.id)),row.id);
  assert.equal(G.validateFormation([{unitId:row.id,kitId:'default'}],99999)[0].unitId,row.id);
 }
 assert.equal(G.models.RGM_79N_SilverHazeKai__default.technologyWeight,3);
 assert.equal(G.models.RAG_79_0096ver__default.technologyWeight,5);
});
test('Duel and linked TB forms have animated idle and complete native shot/flash resources',()=>{
 for(const id of targets){const p=raw(id),m=G.models[id+'__default'];
  const idle=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../assets/units',id,p.animations[p.presentation.idle])));
  assert(Object.values(idle.curves).some(c=>Object.values(c).some(keys=>keys.length>1&&keys.some(k=>k[1]!==keys[0][1]))),id+' static idle');
  for(const w of m.weapons){assert(w.attack.strikes.length>0,id+'/'+w.id);
   if(w.type==='melee')continue;
   assert(w.projectile?.asset,id+'/'+w.id+' projectile');
   assert(fs.existsSync(path.resolve(__dirname,'../assets/units',id,w.projectile.texture)),id+'/'+w.id);
   if(!p.weapons[w.id]?.source?.noMuzzleFlash && !/Shield_Throw|Grenade/.test(w.id))assert(w.muzzleEffects?.length>0,id+'/'+w.id+' flash');
   for(const e of w.muzzleEffects||[])assert(G.catalog.effects[e],id+'/'+e);
  }
 }
});
test('all imported firing chains can attack and damage a deployed enemy',()=>{
 for(const {id} of availability){const g=G.create(false,32,[[{unitId:id,kitId:'default'}],[{unitId:'Type61',kitId:'standard'}]],false,{costLimit:99999,unitCostLimit:99999,fogMode:'disabled'});
  g.tiles.forEach(r=>r.fill('plain'));g.deployment=null;const[a,b]=g.units;Object.assign(a,{x:4,y:5,pilot:{stats:{shooting:200,melee:200,accuracy:200,reaction:200,defense:100,speed:100,leadership:100,awakening:100}}});Object.assign(b,{y:5,hp:1000000,shield:0});
  const m=G.modelOf(a);
  for(const w of m.weapons){Object.assign(a,{en:m.en,acted:false,brokenParts:{}});Object.assign(b,{x:a.x+Math.max(1,w.min),hp:1000000});
   assert(G.canAttack(g,a,b,w),id+'/'+w.id+' blocked');
   for(let i=0;i<20&&b.hp===1000000;i++)G.resolveProjectile(g,a,b,{...w,hitScale:1e6},'counter');
   assert(b.hp<1000000,id+'/'+w.id+' no damage');
  }
 }
});

test('movement dust is limited to ground movement',()=>{for(const id of ['WorkLoader','MS_09F_BR']){const p=raw(id),layer=p.layers.find(l=>l.name==='Movement');if(!layer){assert(p.armamentSource);continue;}assert.deepEqual(layer.visibleWhen,{moving:true,onLand:true});assert(layer.frameFps>0);}});
