const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../shared/rules');
const msOnly = ['EF_RGZ_91B_BR', 'EF_RGZ_91B_CrotchBeamCannon'];
const maOnly = ['EF_RGZ_91B_HighBeamCannon', 'EF_RGZ_91_BWS_DBC'];
function check(model, ma) {
  const ids = model.weapons.map(w => w.id);
  for (const id of ma ? maOnly : msOnly) assert(ids.includes(id), id);
  for (const id of ma ? msOnly : maOnly) assert(!ids.includes(id), id);
  assert(ids.includes('EF_RGZ_91B_MS'));
}
test('Re-GZ Custom only equips weapons enabled in its native form', () => {
  check(G.models.RGZ_91B__standard, false);
  check(G.models.RGZ_91B_MA__standard, true);
  assert.equal(G.models.RGZ_91B_MA__standard.weapons.find(w => w.id === maOnly[0]).en, 120);
});
test('Re-GZ Custom switches usable weapons on transformation and return', () => {
  const e = {unitId:'RGZ_91B',kitId:'standard'};
  const g = G.create(false,1,[[e],[e]],false,{costLimit:99999,unitCostLimit:99999});
  g.tiles.forEach(row => row.fill('plain')); g.deployment = null;
  const u = g.units[0]; u.x = 10; u.y = 10;
  check(G.modelOf(u), false);
  G.useSkill(g,u,'Transform',u.x,u.y);
  assert.equal(G.modelOf(u).prefabId,'RGZ_91B_MA'); check(G.modelOf(u),true);
  G.end(g); G.end(g);
  G.useSkill(g,u,'Transform',u.x,u.y);
  assert.equal(G.modelOf(u).prefabId,'RGZ_91B'); check(G.modelOf(u),false);
});
