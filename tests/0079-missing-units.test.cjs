const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules'),production=require('../shared/production-data.cjs'),tree=require('../shared/development-tree.json');
const ids=['AGX_04','FF_X_II_GP00','MS_06F2_EFSF','RGM_79Powered','RX_78GP00','RX_78GP04G','Type61A5_TroopCarrier','RX_78GP01_Aqua','FA_78NT_1'];
const entry=id=>({unitId:id,kitId:production.defaultKits[id]});
function pair(id){const g=G.create(false,19,[[entry(id)],[{unitId:'Type61',kitId:'standard'}]],false,{costLimit:99999,unitCostLimit:99999,fogMode:'disabled'});g.tiles.forEach(r=>r.fill('plain'));g.deployment=null;const[a,b]=g.units;Object.assign(a,{x:4,y:5});Object.assign(b,{x:5,y:5,hp:1000000,shield:0});return{g,a,b};}
test('all nine imported hulls have localized, production records without technology unlocks and legal attacks',()=>{
 for(const id of ids){
  const p=G.catalog.prefabs.find(p=>p.id===id);assert(p,id);assert(p.localization.en.name);assert(p.localization.ja.name);
  assert(production.licenseOffers[id]?.money>0,id);
  assert(!Object.values(tree).flat().some(n=>n.unlocks.includes(id)),id);
  assert.equal(G.validateFormation([entry(id)],99999)[0].unitId,id);
  const{g,a,b}=pair(id);const m=G.modelOf(a);assert(m.weapons.length,id);
  for(const w of m.weapons){
   Object.assign(a,{en:m.en,acted:false,brokenParts:{}});Object.assign(b,{x:a.x+Math.max(1,w.min),hp:1000000});
   assert(w.nativeTiming?.projectiles>0,id+'/'+w.id);
   assert(G.canAttack(g,a,b,w),id+'/'+w.id+' cannot attack');
   const before=b.hp;
   for(let i=0;i<20&&b.hp===before;i++)G.resolveProjectile(g,a,b,{...w,hitScale:1e6},'counter');
   assert(b.hp<before,id+'/'+w.id+' did no damage');
  }
 }
});
test('GP00 native ejection creates the matching core fighter',()=>{
 const{g,a}=pair('RX_78GP00');const s=G.unitSkills(a).find(s=>s.type==='escape');
 assert.equal(s.spawn.unitId,'FF_X_II_GP00');G.useSkill(g,a,s.id,a.x,a.y+1);
 assert(g.units.some(u=>u.hp>0&&G.modelOf(u).prefabId==='FF_X_II_GP00'));
});
test('Alex left wrist has correct break dependency and SP retains mixed salvo and cooldown',()=>{
 const{g,a}=pair('FA_78NT_1'),m=G.modelOf(a),arm=m.weapons.find(w=>w.id==='EF_RX_78_NT_1_ArmMG'),sp=m.weapons.find(w=>w.id==='FullArmamentSalvo');
 assert.equal(arm.shotCount,16);a.brokenParts={leftArm:true};assert.equal(G.availableStrikes(a,arm).length,0);
 a.brokenParts={rightArm:true};assert.equal(G.availableStrikes(a,arm).length,16);
 assert(G.availableStrikes(a,sp).length<21);
 assert.equal(new Set(sp.projectile.muzzleVariants.map(v=>v.texture)).size,3);
 assert.equal(sp.slot,'skill');assert.equal(sp.cooldownTurns,3);assert.equal(sp.shotCount,21);assert.equal(sp.en,100);
 const channels=new Set(sp.attack.strikes.flatMap(s=>Object.keys(s.damageComponents||sp.damageComponents)));assert(channels.has('beam'));assert(channels.has('shell'));
});
test('Aqua preserves native equipment, shield and water-only stealth',()=>{
 const m=G.models.RX_78GP01_Aqua__default;
 assert.equal(m.movementType,'amphibious');assert.equal(m.stealth.waterOnly,true);assert(m.shield.hp>0);
 assert.deepEqual(m.weapons.map(w=>w.nativeTiming.entry),['action_Weapon0','action_Weapon1','action_Weapon2','action_Weapon3']);
 assert(m.adaptability.water>0);
});
