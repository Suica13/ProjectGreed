const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../shared/conversion-rules.cjs'),Codec=require('../tools/weapon-store.cjs'),B=require('../tools/weapon-balance.cjs'),A=require('../shared/catalog-adjustments.cjs'),fs=require('node:fs');
const rules=C.read(),registry=A.read();
test('era stat formulas multiply before adding, stay idempotent and leave other eras unchanged',()=>{
 for(const [era,expected]of [['UC_0087_T1',[120,117.5,20500]],['UC_0087_T2',[120,117.5,20500]],['UC_0093_T1',[140,135,31000]],['UC_0079_T2',[100,100,10000]],['CE_0071_T1',[100,100,10000]]]){
  const p={stats:{mobility:100,accuracy:100,hp:10000},sourceStats:{technologyEra:era}};C.eraStats(p,rules);assert.deepEqual([p.stats.mobility,p.stats.accuracy,p.stats.hp],expected,era);C.eraStats(p,rules);assert.deepEqual([p.stats.mobility,p.stats.accuracy,p.stats.hp],expected,era+' repeated');
 }
});
test('all catalog era units receive the rule once, with manual offsets applied afterward',()=>{
 const neutral=structuredClone(rules);for(const k of Object.keys(neutral.units))if(k.startsWith('era'))neutral.units[k]=k.endsWith('Offset')?0:1;
 const count={'0087':0,'0093':0};
 for(const ref of require('../assets/unit-catalog.json').units){const raw=JSON.parse(fs.readFileSync('assets/'+ref,'utf8')),era=require('../shared/technology-eras.js').normalize(raw.sourceStats?.technologyEra||(raw.tags||[]).find(t=>/^UC_|^0087|^0093/.test(t))||''),year=/^UC_(0087|0093)_/.exec(era)?.[1];if(!year)continue;
  const p=Codec.expandPrefab(raw),base=Codec.expandPrefab(raw);B.applyWeaponBalance(base,neutral);B.applyWeaponBalance(p,rules);count[year]++;
  const once=structuredClone(p.stats);B.applyWeaponBalance(p,rules);assert.deepEqual(p.stats,once,raw.id+' repeated');
  A.unit(p,registry,raw.weapons);C.roundValues(p);
  for(const [key,kind]of [['mobility','Reaction'],['accuracy','Accuracy'],['hp','Hp']])assert.equal(p.stats[key],Math.round(Number((base.stats[key]*rules.units['era'+year+kind]+rules.units['era'+year+kind+'Offset']+(registry.units[raw.id]?.['/stats/'+key]||0)).toPrecision(14))),raw.id+'/'+key);
 }
 assert(count['0087']>0&&count['0093']>0);console.log('Era coverage',count);
});
