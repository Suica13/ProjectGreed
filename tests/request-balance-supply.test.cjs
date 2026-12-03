const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules.js'),E=require('../shared/economy.js'),Eras=require('../shared/technology-eras.js');
const model=id=>Object.values(G.models).find(m=>m.prefabId===id);
const weapon=(id,key)=>Object.values(G.models).filter(m=>m.prefabId===id).flatMap(m=>m.weapons).find(w=>w.id===key);
test('requested chassis values and COST survive final kit compilation',()=>{
 const b=model('FA_78_1B');assert.equal(b.cost,1100);assert.equal(b.speed,120);assert.equal(b.mobility,150);assert.equal(b.accuracy,145);assert.equal(b.move,4);assert.equal(b.combatRole,'raid');assert.equal(b.attackBonuses.melee,40);assert.equal(b.attackBonuses.shooting,55);
 for(const [id,cost]of Object.entries({FA_78NT_1:1350,MS_09F_BR:1000,HFA_78_3_SUPPLY:2500}))assert.equal(model(id).cost,cost,id);
 for(const k of ['hp','speed','move','mobility','accuracy'])assert.equal(model('FA_78NT_1')[k],model('RX_78NT_1_FA')[k],k);
 const aqua=model('RX_78GP01_Aqua'),fb=model('RX_78GP01_FB');for(const k of ['hp','en','speed','move','mobility','accuracy'])assert.equal(aqua[k],fb[k],k);
 assert.equal(aqua.shield.hp,30000);assert.equal(aqua.adaptability.water,100);
 assert.equal(model('FA_78_2').hp,74000);assert.equal(model('MS_09F_BR').hp,44500);assert.equal(model('RGM_79Powered').hp,49500);assert(model('RGM_79Powered').skills.some(s=>s.type==='fullboost'));
});
test('weapon damage, wrist volley and salvo skill retain correct runtime channels',()=>{
 for(const [key,damage]of Object.entries({Common_Cannon_FA_78_1B:8000,EF_FA_78_1B_MS:500,EF_FA_78_1B_LMS:6000,EF_FA_78_1B_MoveShoot:1250}))assert.equal(weapon('FA_78_1B',key).damagePerShot,damage);
 assert.equal(weapon('FA_78_1B','EF_FA_78_1B_MoveShoot').attackRounds,2);
 assert.equal(weapon('FA_78NT_1','EF_FA_78_1_BR').damagePerShot,7500);assert.equal(weapon('FA_78NT_1','EF_BeamSaber_Lv2').damagePerShot,15000);
 const wrist=weapon('FA_78NT_1','EF_RX_78_NT_1_ArmMG'),reference=model('RX_78NT_1').weapons.find(w=>w.id.startsWith('Common_ArmMG'));
 assert.deepEqual(wrist.damageComponents,reference.damageComponents);assert.equal(wrist.attack.steps.reduce((n,s)=>n+(s.shots||0),0),9);
 const salvo=weapon('FA_78NT_1','FullArmamentSalvo');assert.equal(salvo.slot,'skill');assert.equal(salvo.en,500);assert.equal(salvo.cooldownTurns,3);assert(salvo.attack.steps.some(s=>s.damageComponents?.beam>7600));assert.equal(model('FA_78NT_1').shellFinalResistance,25);
 assert.equal(weapon('FA_78_2','EF_FA_78_2_BeamCannon').damagePerShot,25000);assert.equal(weapon('FA_78_2','EF_FA_78_2_FrameLauncher_MG').damagePerShot,1000);
 for(const id of ['RGM_79G','RGM_79G_Space','RGM_79GL','RGM_79G_EarlyDeployment','RX_78GP00'])assert.equal(weapon(id,'EF_BeamGun').damagePerShot,4500);
});
test('0079 A pool, all S/A cover units and Federation GP unlocks are consistent',()=>{
 const pool=E.supplyPools[0],a=pool.grades.find(g=>g.id==='A').rewards.find(r=>r.kind==='unit').unitIds;
 for(const id of ['MS_09F_BR','RX_77_G','RX_78GP01_Aqua','FA_78_1B','RX_78GP04G','RX_78GP00','AGX_04','RX_78HMT'])assert(a.includes(id));
 assert.deepEqual(new Set(pool.featured),new Set(pool.grades.filter(g=>['S','A'].includes(g.id)).flatMap(g=>g.rewards.filter(r=>r.kind==='unit').flatMap(r=>r.unitIds))));
 const gp=require('../shared/development-tree.json').EFSF.find(n=>n.id==='Tech_EFSF_0079_T2_GPProject');for(const id of ['RGM_79Powered','MS_06F2_EFSF'])assert(gp.unlocks.includes(id));
});
test('Alex salvo damage responds to pilot shooting and reserve magazine in authoritative estimates',()=>{
 const g=G.create(false,17,[[{unitId:'FA_78NT_1',kitId:'default'}],[{unitId:'RGM_79',kitId:'machine_gun'}]],false,{fogMode:'disabled',costLimit:99999,unitCostLimit:99999});
 g.tiles.forEach(row=>row.fill('plain'));const [a,b]=g.units;Object.assign(a,{x:5,y:5,en:1000,pilot:{stats:G.pilots.baseStats()}});Object.assign(b,{x:7,y:5});
 const estimate=()=>G.estimate(g,a,b,G.modelOf(a).weapons.find(w=>w.id==='FullArmamentSalvo')).damage;
 const base=estimate();assert(base>0);a.pilot.stats.shooting=200;assert(estimate()>base);a.pilot.stats.shooting=100;a.plugins=['reserve_magazine'];assert(estimate()>base);
});
test('legacy crates remain UC0079 while era-specific inventory survives validation and receipts',()=>{
 const s=E.initial();s.itemInventory={'cargo-red':2,'cargo-white-ce71':3,'cargo-yellow-uc0087':1};const v=E.validate(s);assert.deepEqual(v.itemInventory,s.itemInventory);
 assert.equal(E.cargoItems.find(i=>i.id==='cargo-red').name,'红色货柜[UC0079]');
 for(const [era,suffix]of [['UC_0079_T2',''],['CE_0071_T1','-ce71'],['UC_0087_T2','-uc0087'],['UC_0093_T1','-uc0093'],['AD_2307_T1','-ad2307']])assert.equal(Eras.cargoId('cargo-white',era),'cargo-white'+suffix);
 assert.throws(()=>E.validate({...s,itemInventory:{'cargo-red-invalid':1}}));
});
