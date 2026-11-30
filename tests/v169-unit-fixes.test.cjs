const test=require('node:test'),assert=require('node:assert/strict'),G=require('../shared/rules');
test('Jegan decoy replaces weapon, costs 100 EN and grants one-turn reaction with three-turn reuse',()=>{
 const entry={unitId:'RGM_89',kitId:'kit_0'},g=G.create(false,1,[[entry],[entry]],false,{costLimit:99999,unitCostLimit:99999});g.tiles.forEach(r=>r.fill('plain'));g.deployment=null;const a=g.units[0];a.x=3;a.y=5;const initial=G.modelOf(a).mobility,en=a.en;
 assert(!G.modelOf(a).weapons.some(w=>w.id==='EF_RGM_89_Decoy'));
 assert(G.canUseSkill(g,a,'DecoyBalloons'));G.useSkill(g,a,'DecoyBalloons',a.x,a.y);assert.equal(a.en,en-100);assert.equal(G.modelOf(a).mobility,initial+50);assert(!G.canUseSkill(g,a,'DecoyBalloons'));assert.equal(a.skillReadyRound.DecoyBalloons,g.round+6);
 const expires=a.pilotBuffs.DecoyBalloons.expiresRound;for(let i=0;i<2;i++)G.end(g);assert.equal(g.round,expires);assert.equal(G.modelOf(a).mobility,initial);assert(!G.canUseSkill(g,a,'DecoyBalloons'));for(let i=0;i<4;i++)G.end(g);assert(G.canUseSkill(g,a,'DecoyBalloons'));a.en=99;assert(!G.canUseSkill(g,a,'DecoyBalloons'));
});
test('HFA weapon energy is populated from full armor roles',()=>{
 const m=G.models.HFA_78_3_SUPPLY__default;for(const [id,en]of Object.entries({EF_RX_78_7_BR:40,EF_HFA_78_3_BeamCannon_Double:80,EF_HFA_78_3_MegaBeamCannon:160,EF_HFA_78_3_BodyMS:50}))assert.equal(m.weapons.find(w=>w.id===id).en,en);
});

test('Jegan shield missiles remain usable after shield destruction but require the left arm',()=>{
 const e={unitId:'RGM_89',kitId:'kit_0'},g=G.create(false,1,[[e],[e]]),a=g.units[0];g.deployment=null;const w=G.modelOf(a).weapons.find(w=>w.id==='EF_RGM_89_ShieldMS');a.shield=0;assert(G.canUse(a,w));a.brokenParts={leftArm:true};assert(!G.canUse(a,w));
});
