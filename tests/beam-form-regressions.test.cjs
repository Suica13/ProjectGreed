const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules'),Skills=require('../shared/unit-skills');
function fixture(prefab='RX_78_4_Bst') {
 const m=Object.values(G.models).find(m=>m.prefabId===prefab),e={unitId:'RGM_79',kitId:'machine_gun'};
 const g=G.create(false,1,[[{unitId:prefab,kitId:m.kitId},e],[e,e]],false,{costLimit:99999,unitCostLimit:99999});
 g.fogMode='disabled';g.tiles.forEach(r=>r.fill('plain'));
 g.units.forEach((u,i)=>Object.assign(u,{x:3+i*3,y:5,hp:1000000,shield:0}));return g;
}
test('one-cell diagonal beams exclude corner neighbors in all quadrants',()=>{
 const model='RGM_79__machine_gun';
 for(const dx of [-1,1])for(const dy of [-1,1])for(const width of [0,1]) {
  const from={x:10,y:10},to={x:10+dx*8,y:10+dy*8},u={model,x:10+dx*3,y:10+dy*3};
  assert(G.irradiationIntersectsUnit(from,to,u,width));
  assert(!G.irradiationIntersectsUnit(from,to,{...u,x:u.x+dx},width));
  assert(!G.irradiationIntersectsUnit(from,to,{...u,y:u.y+dy},width));
 }
});
test('irradiation excludes the shooter by stable ID during normal skill resolution',()=>{
 const g=fixture(),u=g.units[0],skill=G.unitSkills(u).find(s=>s.type==='irradiation'),before=u.hp;
 const event=G.useSkill(g,u,skill.id,u.x+1,u.y);
 assert(!event.hits.some(h=>h.unitId===u.id));assert.equal(u.hp,before);
 assert(event.hits.some(h=>h.unitId===g.units[1].id));
});
const skills=Skills.create({...G,pilots:{skillsOf:()=>[]}});
test('damaged Kyrios MS ignores an old MA return marker',()=>{
 const g=fixture('GN_003'),u=g.units[0];u.defaultFormModel='GN_003_MA__default';u.brokenParts={leftArm:true};
 skills.revertDamaged(u);assert.equal(u.model,'GN_003__default');assert(!u.defaultFormModel);
});
test('damaged Kyrios MA returns to MS even without a saved return marker',()=>{
 const g=fixture('GN_003'),u=g.units[0];u.model='GN_003_MA__default';u.brokenParts={leftArm:true};
 skills.revertDamaged(u);assert.equal(u.model,'GN_003__default');assert(!u.defaultFormModel);
});
test('Kyrios transformation round trip keeps MS as damage fallback',()=>{
 const g=fixture('GN_003'),u=g.units[0];
 G.useSkill(g,u,'Transform',u.x,u.y);assert.equal(u.defaultFormModel,'GN_003__default');
 g.round+=2;G.useSkill(g,u,'Transform',u.x,u.y);assert.equal(u.model,'GN_003__default');assert(!u.defaultFormModel);
 u.brokenParts={leftArm:true};skills.revertDamaged(u);assert.equal(u.model,'GN_003__default');
});

