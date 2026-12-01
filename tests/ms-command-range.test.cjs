const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const G=require("../shared/rules");
function fixture() {
  const entry={unitId:"RGM_79",kitId:"machine_gun"};
  const game=G.create(false,1,[[entry,entry],[entry]],false,{costLimit:99999,unitCostLimit:99999,fogMode:"disabled"});
  game.tiles.forEach(row=>row.fill("plain"));
  const [a,b,enemy]=game.units;
  game.units.forEach((u,i)=>Object.assign(u,{x:5+i,y:5,pilot:{stats:{shooting:100,melee:100,defense:100,speed:100,accuracy:100,reaction:100,leadership:100,awakening:0}}}));
  return {game,a,b,enemy};
}
test("MS command activates strictly above 100 and its painted cells match actual distance and effects",()=>{
  const {game,a,b}=fixture();
  assert.equal(G.commandAura(a).active,false);
  assert.deepEqual(G.commandCells(game,a),[]);
  a.pilot.stats.leadership=101;
  const aura=G.commandAura(a),cells=G.commandCells(game,a),effect=G.commandEffects(game,b);
  assert.equal(aura.active,true);assert.equal(aura.radius,2);
  assert(Object.values(effect).some(value=>value===.1));
  for(let y=0;y<G.mapHeight(game);y++)for(let x=0;x<G.mapWidth(game);x++)
    assert.equal(cells.some(cell=>cell.x===x&&cell.y===y),G.dist(a,{x,y})<=aura.radius);
  a.embarked={carrierId:b.id};
  assert.deepEqual(G.commandCells(game,a),[]);
});
test("MS command range draws for its selection or an affected ally and leaves supply visuals independent",()=>{
  const {game,a,b,enemy}=fixture();
  const context=vm.createContext({Rules:G,game,MapCamera:{rangeVisible:()=>true}});
  vm.runInContext(fs.readFileSync("client/unit-identity.js","utf8")+";globalThis.identity=UnitIdentity;",context);
  let fills=0;
  const ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},setLineDash(){},stroke(){fills++;},fillRect(){assert.fail("aura must not fill terrain");}};
  const draw=selected=>{fills=0;context.identity.drawCommandAura(ctx,a,{x:0,y:0},32,selected);return fills;};
  assert.equal(draw(a),0);
  a.pilot.stats.leadership=101;
  assert(draw(a)>0);
  assert(draw(b)>0);
  assert.equal(draw(enemy),0);assert.equal(draw(null),0);
  b.x=20;assert.equal(draw(b),0);
});

test("aura geometry is cached across camera movement and invalidates when range or position changes",()=>{
 const {game,a}=fixture();a.pilot.stats.leadership=101;
 let calls=0;const rules={...G,commandCells(...args){calls++;return G.commandCells(...args);}};
 const context=vm.createContext({Rules:rules,game,MapCamera:{rangeVisible:k=>k==='command'}});
 vm.runInContext(fs.readFileSync('client/unit-identity.js','utf8')+';globalThis.identity=UnitIdentity;',context);
 let segments=0;const ctx={save(){},restore(){},beginPath(){segments=0;},moveTo(){},lineTo(){segments++;},setLineDash(d){assert.equal(d.length,0);},stroke(){assert.equal(segments,1);}};
 const draw=(tile=32)=>context.identity.drawCommandAura(ctx,a,{x:tile*2,y:tile},tile,a);
 draw();draw(64);draw(16);assert.equal(calls,1);
 a.x++;draw();assert.equal(calls,2);
 a.embarked={carrierId:'carrier'};draw();assert.equal(calls,3);
 delete a.embarked;draw();assert.equal(calls,4);
});
