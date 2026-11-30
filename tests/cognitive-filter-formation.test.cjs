const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../shared/rules.js');
const base={unitId:'RGM_89',kitId:'kit_0'};
for(const mode of ['sweep','mission']) for(const variant of ['plugin','elite']) {
 test(`${mode} formation honors cognitive filter ${variant} without bypassing other restrictions`,()=>{
  const settings={mode,sweepEra:'UC_0079_T1',sweepDifficulty:5,missionEra:'UC_0079_T1',missionTechnologyLimitEnabled:false};
  const restrictions={...G.armyRestrictions(settings,null),requiresCarriers:false};
  const entry=variant==='plugin'?{...base,plugins:['cognitive_filter']}:{...base,unitGrowth:{level:6,experience:0,trait:null,elite:'cognitive_filter'}};
  const plan=(e,r=restrictions,budget=Infinity)=>G.planFormation([e],budget,r);
  assert.equal(plan(base).reasons[0],'not_allowed');
  assert.deepEqual(plan(entry).disabled,[]);
  const formations=G.getMap().spawns.map((_,i)=>i===0?[entry]:null);
  const game=G.create(false,1,formations,true,{costLimit:99999,seatFormationRules:{0:restrictions}});
  assert.equal(game.units.length,1);
  assert.equal(G.formationRestrictionReason(entry,restrictions),null);

  assert.equal(plan(entry,{...restrictions,allowGrowthEraBypass:false}).reasons[0],'not_allowed');
  assert.equal(plan(entry,{...restrictions,bannedFactions:[G.models.RGM_89__kit_0.faction]}).reasons[0],'not_allowed');
  assert.equal(plan(entry,restrictions,1).reasons[0],'cost');
 });
}
